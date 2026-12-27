use lumend::{ACTION_ROLES, Error, MAX_TERM, PositionChanged, Profile, Terms};
use serde::Deserialize;
use soroban_sdk::xdr::{Limits, ReadXdr, ScSpecEntry};
use std::collections::BTreeMap;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Example {
    principal: String,
    interest: String,
    collateral: String,
    principal_units: String,
    interest_units: String,
    collateral_units: String,
    total_units: String,
    profile: String,
    term: String,
    duration_seconds: String,
}

// Human-readable input only exists in cross-language tests. The ABI uses integers.
fn units(value: &str) -> i128 {
    let (whole, fraction) = value.split_once('.').unwrap_or((value, ""));
    assert!(!whole.is_empty() && fraction.len() <= 7);
    assert!(
        whole
            .bytes()
            .chain(fraction.bytes())
            .all(|b| b.is_ascii_digit())
    );
    format!("{whole}{fraction:0<7}")
        .parse::<i64>()
        .unwrap()
        .into()
}

#[test]
fn shared_fixture_amounts_and_durations_are_exact() {
    let fixtures: Vec<Example> =
        serde_json::from_str(include_str!("../../../fixtures/terms.json")).unwrap();
    assert!(fixtures.len() >= 3);
    for row in fixtures {
        let profile = match row.profile.as_str() {
            "Standard" => Profile::Standard,
            "Accelerated" => Profile::Accelerated,
            other => panic!("unexpected profile {other}"),
        };
        let terms = Terms {
            principal: units(&row.principal),
            interest: units(&row.interest),
            collateral: units(&row.collateral),
            term: row.term.parse().unwrap(),
            listing_seconds: 86_400,
        };
        assert_eq!(terms.principal.to_string(), row.principal_units);
        assert_eq!(terms.interest.to_string(), row.interest_units);
        assert_eq!(terms.collateral.to_string(), row.collateral_units);
        assert_eq!(terms.total_due().unwrap().to_string(), row.total_units);
        assert_eq!(
            profile.duration_seconds(terms.term).unwrap().to_string(),
            row.duration_seconds
        );
    }
}

#[test]
fn preserves_one_base_unit_and_checks_classic_account_limits() {
    let max = i128::from(i64::MAX);
    let terms = Terms {
        principal: units("922337203685.4775806"),
        interest: units("0.0000001"),
        collateral: max,
        term: 14,
        listing_seconds: 86_400,
    };
    assert_eq!(terms.total_due(), Ok(max));
    assert_eq!(
        Terms {
            interest: 0,
            ..terms
        }
        .total_due(),
        Ok(max - 1)
    );
    for (principal, interest, collateral) in [
        (0, 0, 1),
        (-1, 2, 1),
        (1, -1, 1),
        (1, 0, 0),
        (1, 0, max + 1),
        (max, 1, 1),
        (i128::MAX, 1, 1),
    ] {
        let invalid = Terms {
            principal,
            interest,
            collateral,
            ..terms
        };
        assert_eq!(invalid.total_due(), Err(Error::InvalidAmount));
    }
}

#[test]
fn chain_and_client_share_the_error_codes_and_authorized_roles() {
    #[derive(Deserialize)]
    struct Interface {
        errors: BTreeMap<String, u32>,
        actions: Vec<String>,
        roles: BTreeMap<String, String>,
        #[serde(rename = "maxTerm")]
        max_term: u32,
    }
    let fixture: Interface =
        serde_json::from_str(include_str!("../../../fixtures/interface.json")).unwrap();
    let ScSpecEntry::UdtErrorEnumV0(errors) =
        ScSpecEntry::from_xdr(Error::spec_xdr(), Limits::none()).unwrap()
    else {
        panic!("missing contract errors");
    };
    let codes: BTreeMap<_, _> = errors
        .cases
        .iter()
        .map(|case| (case.name.to_string(), case.value))
        .collect();
    assert_eq!(codes, fixture.errors);
    assert_eq!(MAX_TERM, fixture.max_term);
    assert_eq!(
        ACTION_ROLES.map(|(action, _)| action),
        fixture.actions.as_slice()
    );
    assert_eq!(ACTION_ROLES.len(), fixture.roles.len());
    for (action, role) in ACTION_ROLES {
        assert_eq!(fixture.roles[action], format!("{role:?}"));
    }
}

#[test]
fn event_topics_are_versioned_and_id_is_u64() {
    use soroban_sdk::xdr::{ScSpecEventParamLocationV0, ScSpecTypeDef};
    let ScSpecEntry::EventV0(event) =
        ScSpecEntry::from_xdr(PositionChanged::spec_xdr(), Limits::none()).unwrap()
    else {
        panic!("missing event schema");
    };
    assert_eq!(event.prefix_topics[0].to_string(), "v1");
    let topics: Vec<_> = event
        .params
        .iter()
        .filter(|param| param.location == ScSpecEventParamLocationV0::TopicList)
        .map(|param| (param.name.to_string(), param.type_.clone()))
        .collect();
    assert_eq!(
        topics,
        [
            ("action".into(), ScSpecTypeDef::Symbol),
            ("position_id".into(), ScSpecTypeDef::U64),
        ]
    );
}

#[test]
fn any_whole_term_up_to_the_cap_scales_by_profile() {
    for (profile, seconds) in [(Profile::Standard, 86_400), (Profile::Accelerated, 60)] {
        for term in [1, 7, 20, 45, 90, MAX_TERM] {
            assert_eq!(
                profile.duration_seconds(term),
                Ok(u64::from(term) * seconds)
            );
        }
        for term in [0, MAX_TERM + 1, u32::MAX] {
            assert_eq!(profile.duration_seconds(term), Err(Error::InvalidTerm));
        }
    }
}
