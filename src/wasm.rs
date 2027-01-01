// SPDX-License-Identifier: AGPL-3.0-or-later

use super::{
    Card, Status,
    cards::INVENTORY,
    scoring::{POINTS, Points},
};
use serde::Serialize;
use std::cell::RefCell;

// One synchronous caller per Wasm instance. Both slices are owned by Rust.
// The caller writes only the requested bytes before evaluate and copies the
// output immediately. No caller-supplied pointer or capacity is trusted.
thread_local! {
    pub(super) static INPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    pub(super) static OUTPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

#[unsafe(no_mangle)]
pub extern "C" fn rally_input(len: u32) -> *mut u8 {
    INPUT.with_borrow_mut(|bytes| {
        bytes.resize(len.min(65_536) as usize, 0);
        bytes.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn rally_evaluate() -> u32 {
    let frame = INPUT.with_borrow(|bytes| super::replay(bytes));
    write_output(frame)
}

pub(super) fn write_output(value: impl Serialize) -> u32 {
    OUTPUT.with_borrow_mut(|bytes| {
        bytes.clear();
        if serde_json::to_writer(&mut *bytes, &value).is_err() {
            return 0;
        }
        bytes.len() as u32
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn rally_output() -> *const u8 {
    OUTPUT.with_borrow(|bytes| bytes.as_ptr())
}

#[derive(Serialize)]
struct Description {
    card: Card,
    family: &'static str,
    copies: usize,
    protects: Option<Card>,
}

#[derive(Serialize)]
struct Rules {
    cards: [Description; INVENTORY.len()],
    points: Points,
}

#[unsafe(no_mangle)]
pub extern "C" fn rally_rules() -> u32 {
    let cards = INVENTORY.map(|(card, copies)| {
        let family = if card.distance().is_some() {
            "road"
        } else if card.hazard().is_some() {
            "obstacle"
        } else if card.is_trump() {
            "safety"
        } else {
            "remedy"
        };
        // A single card name is only meaningful for one-to-one protections.
        let mut hazards = INVENTORY
            .iter()
            .map(|(c, _)| *c)
            .filter(|c| c.hazard().and_then(Status::trump) == Some(card));
        let protects = match (hazards.next(), hazards.next()) {
            (one, None) => one,
            _ => None,
        };
        Description {
            card,
            family,
            copies,
            protects,
        }
    });
    write_output(Rules {
        cards,
        points: POINTS,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{Value, json};

    #[test]
    fn guide_exports_all_families_copy_counts_and_protection_pairs() {
        let length = rally_rules();
        let guide: Value =
            OUTPUT.with_borrow(|bytes| serde_json::from_slice(&bytes[..length as usize]).unwrap());
        assert_eq!(
            guide["points"],
            json!({
                "perKm":1,"victory":400,"perTrump":100,"set":300,"perBlitz":200,
                "winCareful":300,"perShutout":500,"extension":200
            })
        );
        let cards = guide["cards"].as_array().unwrap();
        assert_eq!(cards.len(), 19);
        for (family, names, total) in [
            ("road", "km25 km50 km75 km100 km200", 50),
            ("obstacle", "flat motor empty stop limit", 18),
            ("remedy", "go repair unlimit tire spare", 38),
            ("safety", "priority garage service station", 4),
        ] {
            let group: Vec<_> = cards.iter().filter(|c| c["family"] == family).collect();
            let names_in_order: Vec<_> =
                group.iter().map(|c| c["card"].as_str().unwrap()).collect();
            assert_eq!(names_in_order.join(" "), names);
            assert_eq!(
                group
                    .iter()
                    .map(|c| c["copies"].as_u64().unwrap())
                    .sum::<u64>(),
                total
            );
        }
        for item in cards {
            let expected = match item["card"].as_str().unwrap() {
                "station" => json!("empty"),
                "garage" => json!("motor"),
                "service" => json!("flat"),
                _ => Value::Null,
            };
            assert_eq!(item.get("protects"), Some(&expected));
        }
    }
}
