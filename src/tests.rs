// SPDX-License-Identifier: AGPL-3.0-or-later

use super::*;

fn rally(count: usize, teams: bool) -> Rally {
    Rally::new(count, teams, 9, 0).unwrap()
}

#[test]
fn first_driver_can_finish_against_every_bot_lineup() {
    for (count, teams) in [(2, false), (3, false), (4, false), (4, true)] {
        let mut r = rally(count, teams);
        for _ in 0..96 {
            let frame = r.frame();
            let Some(actor) = frame.board.actor else {
                break;
            };
            let view = &frame.seats[actor];
            assert_eq!(view.hand.len(), 5);
            let choice = if actor == 0 { 0 } else { frame.bot.unwrap() };
            assert!(r.apply(actor, choice));
        }
        let board = r.frame().board;
        assert!(board.actor.is_none());
        assert_eq!(board.sides.len(), if teams { 2 } else { count });
        assert!(board.sides.iter().any(|side| side.km == 1000));
        assert!(board.sides.iter().any(|side| side.rank == 1));
        assert!(!r.apply(0, 0));
    }
}

#[test]
fn illegal_lineups_are_rejected() {
    for (count, teams) in [(0, false), (1, false), (5, false), (3, true), (2, true)] {
        assert!(Rally::new(count, teams, 7, 0).is_none());
    }
    assert!(Rally::new(4, true, 4, 4).is_none());
}

#[test]
fn only_next_partner_can_answer_empty_and_reaction_does_not_skip_their_turn() {
    let mut r = rally(4, true);
    r.sides[1].km = 150;
    r.hands[0][0] = Card::Empty;
    r.hands[1][0] = Card::Spare;
    assert!(!r.apply(2, 0));
    assert!(!r.apply(0, 999));
    assert!(r.apply(0, 2)); // Fast, detour, then empty against B.
    let before = r.frame();
    assert_eq!(before.board.reaction, Some(0));
    assert_eq!(before.board.actor, Some(1));
    assert!(before.seats[3].options.is_empty());
    assert!(!r.apply(3, 0));
    assert!(!r.apply(0, 2));
    assert!(r.apply(1, 1)); // Use a spare pack
    let after = r.frame();
    assert_eq!(after.board.actor, Some(1));
    assert_eq!(after.board.reaction, None);
    assert_eq!(after.board.sides[1].km, 150);
    assert_eq!(after.board.sides[1].battery, Battery::Ready);
    r.hands[1][0] = Card::Eco;
    assert!(r.apply(1, 0));
    assert_eq!(r.frame().board.actor, Some(2));
    assert_eq!(r.sides[1].battery, Battery::Ready);
    r.hands[2][0] = Card::Empty;
    assert!(r.apply(2, 2));
    assert_eq!(r.frame().board.actor, Some(3));
}

#[test]
fn pass_stops_car_until_help_or_a_charging_stop() {
    for (card, km) in [(Card::Spare, 275), (Card::Eco, 200), (Card::Station, 250)] {
        let mut r = rally(3, false);
        r.sides[2].km = 200;
        r.hands[0][0] = Card::Empty;
        r.hands[2] = [card; 5];
        assert!(r.apply(0, 2));
        assert_eq!(r.frame().board.actor, Some(2));
        if card == Card::Eco {
            assert_eq!(r.options(2).len(), 1);
        }
        assert!(r.apply(2, 0));
        assert_eq!(r.sides[2].battery, Battery::Empty);
        assert!(r.apply(1, 0));
        assert!(r.apply(2, 0));
        assert_eq!(r.sides[2].km, km);
        assert_ne!(r.sides[2].battery, Battery::Empty);
    }
}

#[test]
fn detour_costs_25_and_denies_an_attack() {
    let mut r = rally(2, false);
    r.hands[0][0] = Card::Boost;
    r.hands[1][0] = Card::Empty;
    assert!(r.apply(0, 1));
    assert_eq!(r.sides[0].km, 125);
    assert!(
        r.frame().seats[1]
            .options
            .iter()
            .all(|o| o.target.is_none())
    );
}

#[test]
fn first_checkpoint_award_is_unique_and_ties_use_distance_then_shared_rank() {
    let mut r = rally(4, false);
    r.sides[0].km = 200;
    r.hands[0][0] = Card::Eco;
    assert!(r.apply(0, 0));
    assert_eq!(r.frame().board.sides[0].score, 325);
    r.sides[1].km = 225;
    r.hands[1][0] = Card::Eco;
    assert!(r.apply(1, 0));
    r.sides[2].km = 325;
    r.sides[3].km = 900;
    r.hands[3][0] = Card::Boost;
    r.apply(2, 0);
    r.sides[2].km = 325;
    assert!(r.apply(3, 0));
    let b = r.frame().board;
    assert_eq!(b.sides[3].km, 1000);
    assert_eq!(b.sides[0].rank, 4);
    assert_eq!(b.sides[1].rank, 2);
    assert_eq!(b.sides[2].rank, 2);
}

#[test]
fn station_counter_protects_both_teammates_until_the_finish() {
    let mut r = rally(4, true);
    r.sides[1].km = 100;
    r.hands[0][0] = Card::Empty;
    r.hands[1][0] = Card::Station;
    assert!(r.apply(0, 2));
    assert!(r.apply(1, 1));
    for seat in [1, 2, 3] {
        r.hands[seat][0] = Card::Eco;
        assert!(r.apply(seat, 0));
    }
    assert_eq!(r.sides[1].battery, Battery::Station);
    r.hands[0][0] = Card::Empty;
    assert!(r.options(0).iter().all(|o| o.target.is_none()));
}

#[test]
fn replay_rejects_bad_seat_bad_move_and_wrong_phase() {
    let valid = br#"{"count":3,"teams":false,"seed":45,"start":1,"moves":[[1,0],[2,1]]}"#;
    let frame = replay(valid).unwrap();
    assert_eq!(frame.board.actor, Some(0));
    assert_eq!(frame.board.revision, 2);
    assert!(
        replay(br#"{"count":3,"teams":false,"seed":45,"start":1,"moves":[[1,0],[1,0]]}"#).is_none()
    );
    assert!(
        replay(br#"{"count":3,"teams":false,"seed":45,"start":1,"moves":[[1,100]]}"#).is_none()
    );
    assert!(replay(b"null").is_none());
}
