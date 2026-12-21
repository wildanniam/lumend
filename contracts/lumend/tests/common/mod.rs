// Each integration test compiles this module separately and uses a subset of these helpers.
#![allow(dead_code)]

use lumend::{Lumend, LumendClient, Profile, Terms};
use soroban_env_host::storage::AccessType;
use soroban_sdk::{
    Address, Bytes, Env, IntoVal, Symbol, TryFromVal, Val,
    testutils::{AuthorizedFunction, AuthorizedInvocation, EnvTestConfig, Ledger, MockAuthInvoke},
    token::TokenClient,
    xdr::*,
};
use std::rc::Rc;

pub const UNIT: i128 = 10_000_000;
const ISSUER: &str = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";

pub fn terms() -> Terms {
    Terms {
        principal: 8 * UNIT,
        interest: UNIT / 5,
        collateral: 100 * UNIT,
        term: 7,
        listing_seconds: 86_400,
    }
}

pub enum Line {
    Ready,
    Missing,
    Frozen,
    Full,
}

pub struct Fixture {
    pub env: Env,
    pub id: Address,
    pub borrower: Address,
    pub lender: Address,
    pub other: Address,
    pub xlm: Address,
    pub usdc: Address,
}

fn usdc(env: &Env) -> AlphaNum4 {
    AlphaNum4 {
        asset_code: AssetCode4(*b"USDC"),
        issuer: (&Address::from_str(env, ISSUER)).try_into().unwrap(),
    }
}

// The host derives both SAC IDs from the network and issuer, independently of Lumend.
fn sac(env: &Env, asset: Asset) -> Address {
    let create = HostFunction::CreateContract(CreateContractArgs {
        contract_id_preimage: ContractIdPreimage::Asset(asset),
        executable: ContractExecutable::StellarAsset,
    });
    Address::try_from_val(env, &env.host().invoke_function(create).unwrap()).unwrap()
}

fn entry(env: &Env, key: LedgerKey, data: Option<LedgerEntryData>) {
    let value = data.map(|data| {
        (
            Rc::new(LedgerEntry {
                data,
                ..Default::default()
            }),
            None,
        )
    });
    env.host()
        .setup_storage_entry(Rc::new(key), value, AccessType::ReadWrite)
        .unwrap();
}

fn set_xlm(env: &Env, owner: &Address, balance: i64) {
    let account_id: AccountId = owner.try_into().unwrap();
    entry(
        env,
        LedgerKey::Account(LedgerKeyAccount {
            account_id: account_id.clone(),
        }),
        Some(LedgerEntryData::Account(AccountEntry {
            account_id,
            balance,
            num_sub_entries: 1,
            thresholds: Thresholds([1; 4]),
            ..Default::default()
        })),
    );
}

impl Fixture {
    pub fn new(profile: Profile) -> Self {
        Self::with_contract(profile, Lumend)
    }

    pub fn with_contract(
        profile: Profile,
        contract: impl soroban_sdk::testutils::Register,
    ) -> Self {
        let env = Env::new_with_config(EnvTestConfig {
            capture_snapshot_at_drop: false,
        });
        let passphrase = Bytes::from_slice(&env, b"Test SDF Network ; September 2015");
        env.ledger()
            .set_network_id(env.crypto().sha256(&passphrase).to_array());
        env.ledger().set_timestamp(1_800_000_000);
        env.ledger().set_sequence_number(100);
        env.ledger().set_base_reserve(5_000_000);
        env.ledger().set_min_persistent_entry_ttl(120_960);
        env.ledger().with_mut(|info| info.max_entry_ttl = 3_110_400);
        set_xlm(&env, &Address::from_str(&env, ISSUER), 100 * UNIT as i64);
        let xlm = sac(&env, Asset::Native);
        let usdc = sac(&env, Asset::CreditAlphanum4(usdc(&env)));
        let id = env.register(contract, (profile, &xlm, &usdc));
        let [borrower, lender, other] = [1, 2, 3].map(|byte| {
            let pk = PublicKey::PublicKeyTypeEd25519(Uint256([byte; 32]));
            Address::try_from_val(&env, &ScAddress::Account(AccountId(pk))).unwrap()
        });
        let f = Self {
            env,
            id,
            borrower,
            lender,
            other,
            xlm,
            usdc,
        };
        for owner in [&f.borrower, &f.lender, &f.other] {
            f.xlm_capacity(owner, true);
            f.line(owner, Line::Ready);
        }
        f.env.mock_all_auths();
        f
    }

    pub fn deploy(&self, profile: Profile) -> Address {
        self.env.register(Lumend, (profile, &self.xlm, &self.usdc))
    }

    pub fn client(&self) -> LumendClient<'_> {
        LumendClient::new(&self.env, &self.id)
    }

    pub fn balance(&self, asset: &Address, owner: &Address) -> i128 {
        TokenClient::new(&self.env, asset).balance(owner)
    }

    pub fn time(&self, now: u64) {
        self.env.ledger().set_timestamp(now);
    }

    pub fn xlm_capacity(&self, owner: &Address, available: bool) {
        set_xlm(
            &self.env,
            owner,
            if available {
                10_000 * UNIT as i64
            } else {
                i64::MAX
            },
        );
    }

    // Fault injection changes only the test ledger, never the contract or its escrow.
    pub fn line(&self, owner: &Address, state: Line) {
        let account_id: AccountId = owner.try_into().unwrap();
        let asset = TrustLineAsset::CreditAlphanum4(usdc(&self.env));
        let key = LedgerKey::Trustline(LedgerKeyTrustLine {
            account_id: account_id.clone(),
            asset: asset.clone(),
        });
        if matches!(state, Line::Missing) {
            entry(&self.env, key, None);
            return;
        }
        let balance = match self
            .env
            .host()
            .get_ledger_entry(&Rc::new(key.clone()))
            .unwrap()
        {
            Some((line, _)) => match &line.data {
                LedgerEntryData::Trustline(line) => line.balance,
                _ => unreachable!(),
            },
            None => 1_000 * UNIT as i64,
        };
        entry(
            &self.env,
            key,
            Some(LedgerEntryData::Trustline(TrustLineEntry {
                account_id,
                asset,
                balance,
                flags: u32::from(!matches!(state, Line::Frozen)),
                limit: if matches!(state, Line::Full) {
                    balance
                } else {
                    i64::MAX
                },
                ..Default::default()
            })),
        );
    }

    pub fn sign_as(&self, signer: &Address, action: &str, args: soroban_sdk::Vec<Val>) {
        self.env
            .host()
            .set_source_account(signer.try_into().unwrap())
            .unwrap();
        self.env.set_auths(&[SorobanAuthorizationEntry {
            credentials: SorobanCredentials::SourceAccount,
            root_invocation: MockAuthInvoke {
                contract: &self.id,
                fn_name: action,
                args,
                sub_invokes: &[],
            }
            .into(),
        }]);
    }
}

// Check the exact root authorization and the only transfer the signer approves.
// A transfer out of escrow must not require a second signature from the maker.
pub fn assert_auth(
    f: &Fixture,
    signer: &Address,
    action: &str,
    args: soroban_sdk::Vec<Val>,
    transfer: (&Address, &Address, i128),
) {
    let call = |contract: &Address, name: &str, args| {
        AuthorizedFunction::Contract((contract.clone(), Symbol::new(&f.env, name), args))
    };
    let (token, to, amount) = transfer;
    let debit = AuthorizedInvocation {
        function: call(token, "transfer", (signer, to, amount).into_val(&f.env)),
        sub_invocations: vec![],
    };
    let root = AuthorizedInvocation {
        function: call(&f.id, action, args),
        sub_invocations: vec![debit],
    };
    assert_eq!(f.env.auths(), [(signer.clone(), root)]);
}
