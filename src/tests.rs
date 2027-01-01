// SPDX-License-Identifier: AGPL-3.0-or-later

use super::*;

fn rally(count: usize, teams: bool) -> Rally {
    Rally::new(count, teams, 9, 0, false).unwrap()
}

#[test]
fn illegal_lineups_are_rejected() {
    for (count, teams) in [(0, false), (1, false), (5, false), (3, true), (2, true)] {
        assert!(Rally::new(count, teams, 7, 0, false).is_none());
    }
    assert!(Rally::new(4, true, 4, 4, false).is_none());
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

#[test]
fn the_active_hand_includes_the_first_draw() {
    let frame = replay(br#"{"count":3,"teams":false,"seed":45,"start":1,"moves":[]}"#).unwrap();
    assert_eq!(frame.seats[1].hand.len(), 7);
    assert_eq!(frame.seats[0].hand.len(), 6);
}

#[test]
fn a_solo_rally_starts_at_700_with_the_original_stock() {
    let frame = replay(br#"{"count":3,"teams":false,"seed":45,"start":1,"moves":[]}"#).unwrap();
    let value = serde_json::to_value(frame).unwrap();
    assert_eq!(value["board"]["goal"], 700);
    assert_eq!(value["board"]["remaining"], 91);
    assert_eq!(value["board"]["sides"][0]["status"], "start");
}

#[test]
fn the_opening_player_can_never_drive_before_clearance() {
    let frame = replay(br#"{"count":3,"teams":false,"seed":45,"start":1,"moves":[]}"#).unwrap();
    assert!(frame.seats[1].options.iter().all(|o| o.delta == 0));
}

#[test]
fn bonus_fields_are_zero_before_play() {
    let board = serde_json::to_value(rally(2, false).frame().board).unwrap();
    assert_eq!(
        board["sides"][0]["bonus"],
        serde_json::json!({
            "victory":0,"trumps":0,"set":0,"blitz":0,"careful":0,"shutout":0,"extension":0
        })
    );
}

#[test]
fn the_dealt_cards_and_stock_form_the_complete_deck() {
    let r = rally(4, true);
    let all = r.hands.iter().flatten().chain(&r.deck.pile);
    let mut counts = std::collections::BTreeMap::new();
    for card in all {
        *counts
            .entry(
                serde_json::to_value(card)
                    .unwrap()
                    .as_str()
                    .unwrap()
                    .to_owned(),
            )
            .or_insert(0) += 1;
    }
    assert_eq!(
        serde_json::to_value(counts).unwrap(),
        serde_json::json!({
            "km25":12, "km50":11, "km75":11, "km100":12,"km200":4,
            "flat":3,"motor":3,"empty":3,"stop":5,"limit":4,
            "go":14,"repair":6,"unlimit":6,"tire":6,"spare":6,
            "priority":1,"garage":1,"service":1,"station":1
        })
    );
}

#[test]
fn team_scoring_shares_a_1000_km_course() {
    let board = serde_json::to_value(rally(4, true).frame().board).unwrap();
    assert_eq!(board["goal"], 1000);
    assert_eq!(board["remaining"], 85);
    assert_eq!(board["sides"].as_array().unwrap().len(), 2);
}

#[test]
fn an_unplayable_hand_discards_one_card_and_the_next_seat_draws() {
    let mut r = rally(3, false);
    let same = Card::Km100;
    r.hands[0].fill(same);
    assert_eq!(r.options(0).len(), 7);
    assert!(r.apply(0, 0));
    let frame = r.frame();
    assert_eq!(frame.seats[0].hand.len(), 6);
    assert_eq!(frame.seats[1].hand.len(), 7);
    let board = serde_json::to_value(frame.board).unwrap();
    assert_eq!(board["discard"], serde_json::to_value(same).unwrap());
    assert_eq!(board["events"][0]["route"], "discard");
}

#[test]
fn blitz_adds_exactly_200_on_top_of_the_trump_not_300() {
    let mut r = rally(2, false);
    r.sides[1].km = 75;
    r.sides[1].trumps = vec![Card::Station];
    r.sides[1].blitz = vec![Card::Station];
    r.phase = Phase::Finished(None);
    let b = r.frame().board;
    assert_eq!(b.sides[1].bonus.blitz, 200);
    assert_eq!(b.sides[1].bonus.trumps, 100);
    assert_eq!(b.sides[1].score, 375);
    assert_eq!(b.sides[1].rank, 1);
}

#[test]
fn each_trump_and_blitz_stacks_with_the_complete_set_bonus_once() {
    let mut r = rally(2, false);
    r.sides[0].trumps = vec![Card::Priority, Card::Service, Card::Garage, Card::Station];
    r.sides[0].blitz = vec![Card::Garage, Card::Priority];
    let b = r.frame().board;
    assert_eq!(b.sides[0].bonus.trumps, 400);
    assert_eq!(b.sides[0].bonus.set, 300);
    assert_eq!(b.sides[0].bonus.blitz, 400);
    assert_eq!(b.sides[0].score, 1100);
    r.sides[0].trumps.pop();
    let b = r.frame().board;
    assert_eq!(b.sides[0].bonus.set, 0);
    assert_eq!(b.sides[0].score, 700);
}

#[test]
fn victory_careful_and_shutout_bonuses_only_go_to_the_finisher() {
    let mut r = rally(4, false);
    r.sides[0].km = 725;
    r.sides[1].km = 50;
    r.phase = Phase::Finished(Some(0));
    let b = r.frame().board;
    let car = &b.sides[0];
    assert_eq!(car.bonus.victory, 400);
    assert_eq!(car.bonus.careful, 300);
    assert_eq!(car.bonus.shutout, 1000);
    assert_eq!(car.score, 2425);
    assert_eq!(b.sides[1].score, 50);
    assert_eq!(b.sides[2].score, 0);
    assert_eq!(b.sides[3].score, 0);
    r.sides[0].distances.push(Card::Km200);
    assert_eq!(r.frame().board.sides[0].score, 2125);
}

#[test]
fn a_team_shutout_is_one_bonus_and_the_finisher_is_distinct_from_points_rank() {
    let mut r = rally(4, true);
    r.phase = Phase::Finished(Some(1));
    r.sides[1].km = 1000;
    r.sides[1].distances.push(Card::Km200);
    assert_eq!(r.frame().board.sides[1].score, 1900);
    r.sides[0].km = 900;
    r.sides[0].trumps = vec![Card::Priority, Card::Garage];
    r.sides[0].blitz = r.sides[0].trumps.clone();
    let b = r.frame().board;
    assert_eq!(b.winner, Some(1));
    assert_eq!((b.sides[0].score, b.sides[0].rank), (1500, 1));
    assert_eq!((b.sides[1].score, b.sides[1].rank), (1400, 2));
}

#[test]
fn extension_rewards_whichever_car_finishes_including_the_caller() {
    for finisher in [0, 1] {
        let mut r = rally(2, false);
        r.course = Course::Extended(0);
        r.sides[0].km = 700;
        r.sides[1].km = 600;
        r.sides[finisher].km = 1025;
        r.phase = Phase::Finished(Some(finisher));
        let b = r.frame().board;
        assert_eq!(b.sides[finisher].score, 1925);
        assert_eq!(b.sides[finisher].bonus.extension, 200);
        assert_eq!(b.sides[1 - finisher].bonus.extension, 0);
    }
}

#[test]
fn no_finish_means_no_victory_and_failed_extension_pays_every_opponent() {
    let mut r = rally(3, false);
    r.sides[0].km = 700;
    r.sides[1].km = 500;
    r.sides[2].km = 500;
    r.course = Course::Extended(0);
    assert_eq!(r.frame().board.sides[1].score, 500);
    r.phase = Phase::Finished(None);
    let b = r.frame().board;
    assert!(b.winner.is_none());
    for side in &b.sides {
        assert_eq!((side.score, side.rank), (700, 1));
        assert_eq!(side.bonus.victory, 0);
    }
    assert_eq!(b.sides[0].bonus.extension, 0);
    assert_eq!(b.sides[1].bonus.extension, 200);
    assert_eq!(b.sides[2].bonus.extension, 200);
    r.course = Course::Solo;
    r.sides[0].km = 600;
    assert_eq!(r.frame().board.sides[1].score, 500);
}

fn play(r: &mut Rally, actor: Seat, route: Route, card: Option<Card>, target: Option<Side>) {
    let choices = r.options(actor);
    let pos = choices.iter().position(|c| {
        c.route == route && c.target == target && c.slot.map(|i| r.hands[actor][i]) == card
    });
    assert!(
        pos.is_some(),
        "seat {actor} cannot play {route:?} {card:?} against {target:?} in {choices:?}"
    );
    assert!(r.apply(actor, pos.unwrap()));
}

fn can(r: &Rally, actor: Seat, route: Route, card: Card) -> bool {
    r.options(actor)
        .iter()
        .any(|c| c.route == route && c.slot.is_some_and(|i| r.hands[actor][i] == card))
}

#[test]
fn clearance_requires_go_or_priority_and_discard_is_only_a_last_resort() {
    use Card::*;
    let mut r = rally(2, false);
    r.hands[0] = vec![Km200, Go, Priority, Spare];
    assert_eq!(r.options(0).len(), 2);
    assert!(can(&r, 0, Route::Aid, Go));
    assert!(can(&r, 0, Route::Trump, Priority));
    play(&mut r, 0, Route::Aid, Some(Go), None);
    assert_eq!(r.sides[0].status, Status::Ready);
    r.hands[1] = vec![Priority];
    play(&mut r, 1, Route::Trump, Some(Priority), None);
    assert_eq!(r.sides[1].status, Status::Ready);
    assert!(can(&r, 0, Route::Drive, Km200));
    assert!(r.deck.discard.is_none());
}

#[test]
fn distances_require_clearance_obey_the_limit_and_keep_all_kilometres() {
    use Card::*;
    for (card, km) in [
        (Km25, 25),
        (Km50, 50),
        (Km75, 75),
        (Km100, 100),
        (Km200, 200),
    ] {
        let mut r = rally(2, false);
        r.hands[0] = vec![card];
        assert!(!can(&r, 0, Route::Drive, card));
        r.sides[0].status = Status::Limit;
        assert_eq!(can(&r, 0, Route::Drive, card), km <= 50);
        r.sides[0].status = Status::Ready;
        r.sides[0].km = 675;
        play(&mut r, 0, Route::Drive, Some(card), None);
        let b = r.frame().board;
        assert_eq!(b.sides[0].km, 675 + km);
        assert_eq!(b.sides[0].distances, [card]);
        assert_eq!(b.winner, Some(0));
        assert_eq!(b.actor, None);
        assert_eq!(b.events[0].delta, km);
        assert!(!r.apply(1, 0));
    }
}

#[test]
fn partners_share_the_two_hundred_kilometre_card_cap() {
    let mut r = rally(4, true);
    r.sides[0].status = Status::Ready;
    r.sides[0].distances = vec![Card::Km200];
    r.sides[0].km = 200;
    r.hands[0] = vec![Card::Km200];
    play(&mut r, 0, Route::Drive, Some(Card::Km200), None);
    r.hands[1] = vec![Card::Go];
    play(&mut r, 1, Route::Aid, Some(Card::Go), None);
    r.hands[2] = vec![Card::Km200, Card::Km100];
    assert!(!can(&r, 2, Route::Drive, Card::Km200));
    play(&mut r, 2, Route::Drive, Some(Card::Km100), None);
    assert_eq!(r.sides[0].km, 500);
}

#[test]
fn repair_matrix_requires_go_except_with_priority_or_a_matching_trump() {
    use Card::*;
    for (status, aid, trump) in [
        (Status::Flat, Tire, Service),
        (Status::Motor, Repair, Garage),
        (Status::Empty, Spare, Station),
        (Status::Stop, Go, Priority),
        (Status::Limit, Unlimit, Priority),
    ] {
        for priority in [false, true] {
            if priority && trump == Priority {
                continue;
            }
            let mut r = rally(2, false);
            r.sides[0].status = status;
            if priority {
                r.sides[0].trumps.push(Priority);
            }
            r.hands[0] = vec![Tire, Repair, Spare, Go, Unlimit];
            assert_eq!(r.options(0).len(), 1);
            play(&mut r, 0, Route::Aid, Some(aid), None);
            if priority || trump == Priority {
                assert_eq!(r.sides[0].status, Status::Ready);
            } else {
                assert_eq!(r.sides[0].status, Status::Repaired);
                r.hands[1] = vec![Go];
                play(&mut r, 1, Route::Aid, Some(Go), None);
                r.hands[0] = vec![Go, Km50];
                assert!(!can(&r, 0, Route::Drive, Km50));
                play(&mut r, 0, Route::Aid, Some(Go), None);
                assert_eq!(r.sides[0].status, Status::Ready);
            }
        }
        let mut r = rally(2, false);
        r.sides[0].status = status;
        r.hands[0] = vec![trump];
        play(&mut r, 0, Route::Trump, Some(trump), None);
        assert_eq!(r.sides[0].status, Status::Ready);
        assert_eq!(r.sides[0].trumps, [trump]);
        assert_eq!(r.frame().board.sides[0].score, 100);
    }
}

#[test]
fn unrelated_trumps_do_not_clear_a_breakdown_or_start_an_idle_car() {
    for (status, card) in [
        (Status::Start, Card::Garage),
        (Status::Empty, Card::Service),
        (Status::Motor, Card::Priority),
    ] {
        let mut r = rally(2, false);
        r.sides[0].status = status;
        r.hands[0] = vec![card];
        play(&mut r, 0, Route::Trump, Some(card), None);
        assert_eq!(r.sides[0].status, status);
    }
}

#[test]
fn exhaustion_plays_out_remaining_hands_skipping_empty_seats_without_reshuffling() {
    let mut r = rally(3, false);
    r.deck.pile.clear();
    r.hands = vec![vec![Card::Go], vec![], vec![Card::Go, Card::Km100]];
    play(&mut r, 0, Route::Aid, Some(Card::Go), None);
    assert_eq!(r.phase.actor(), Some(2));
    play(&mut r, 2, Route::Aid, Some(Card::Go), None);
    assert_eq!(r.phase.actor(), Some(2));
    play(&mut r, 2, Route::Drive, Some(Card::Km100), None);
    let b = r.frame().board;
    assert_eq!(b.actor, None);
    assert_eq!(b.winner, None);
    assert_eq!(b.remaining, 0);
    assert_eq!(b.sides[2].score, 100);
}

const ATTACKS: [(Card, Status, Card); 5] = [
    (Card::Flat, Status::Flat, Card::Service),
    (Card::Motor, Status::Motor, Card::Garage),
    (Card::Empty, Status::Empty, Card::Station),
    (Card::Stop, Status::Stop, Card::Priority),
    (Card::Limit, Status::Limit, Card::Priority),
];

#[test]
fn attacks_only_target_unprotected_opponents_with_clearance() {
    for (card, _, trump) in ATTACKS {
        let mut r = rally(4, false);
        r.hands[0] = vec![card];
        for status in [
            Status::Start,
            Status::Flat,
            Status::Empty,
            Status::Stop,
            Status::Motor,
            Status::Limit,
            Status::Repaired,
        ] {
            r.sides[1].status = status;
            assert!(!can(&r, 0, Route::Attack, card));
        }
        for car in &mut r.sides {
            car.status = Status::Ready;
        }
        r.sides[2].trumps.push(trump);
        assert_eq!(
            r.options(0).iter().map(|c| c.target).collect::<Vec<_>>(),
            [Some(1), Some(3)]
        );
    }
}

#[test]
fn passing_waits_for_the_target_then_resumes_after_the_attacker() {
    for (card, status, _) in ATTACKS {
        let mut r = rally(3, false);
        r.sides[2].status = Status::Ready;
        r.hands[0] = vec![card];
        r.hands[2] = vec![Card::Go];
        let remaining = r.deck.pile.len();
        play(&mut r, 0, Route::Attack, Some(card), Some(2));
        let b = r.frame().board;
        assert_eq!(
            (b.actor, b.reaction, b.remaining),
            (Some(2), Some(0), remaining)
        );
        assert_eq!(b.sides[0].km, 0);
        assert_eq!(b.sides[2].status, Status::Ready);
        assert!(!r.apply(1, 0));
        assert_eq!(r.options(2).len(), 1);
        play(&mut r, 2, Route::Yield, None, None);
        assert_eq!(r.sides[2].status, status);
        assert_eq!(r.phase.actor(), Some(1));
        assert_eq!(r.hands[2], [Card::Go]);
        assert_eq!(r.deck.pile.len(), remaining - 1);
        assert_eq!(r.deck.discard, None);
    }
}

#[test]
fn only_the_matching_trump_blitzes_then_skips_to_the_responder_with_two_draws() {
    for (card, _, trump) in ATTACKS {
        let mut r = rally(3, false);
        r.sides[2].status = Status::Ready;
        r.hands[0] = vec![card];
        r.hands[2] = vec![
            Card::Service,
            Card::Garage,
            Card::Station,
            Card::Priority,
            Card::Spare,
            Card::Go,
        ];
        let remaining = r.deck.pile.len();
        play(&mut r, 0, Route::Attack, Some(card), Some(2));
        assert_eq!(r.options(2).len(), 2);
        play(&mut r, 2, Route::Blitz, Some(trump), None);
        let b = r.frame().board;
        assert_eq!(
            (b.actor, b.reaction, b.remaining),
            (Some(2), None, remaining - 2)
        );
        assert_eq!(r.hands[2].len(), 7);
        assert_eq!(b.discard, Some(card));
        assert_eq!(b.sides[2].status, Status::Ready);
        assert_eq!(b.sides[2].trumps, [trump]);
        assert_eq!(b.sides[2].blitz, [trump]);
        assert_eq!(b.sides[2].bonus.blitz, 200);
        assert_eq!(b.sides[2].score, 300);
    }
}

#[test]
fn only_next_partner_responds_even_if_other_partner_has_the_trump() {
    let mut r = rally(4, true);
    r.sides[1].status = Status::Ready;
    r.hands[0] = vec![Card::Empty];
    r.hands[1] = vec![Card::Go];
    r.hands[3] = vec![Card::Station];
    play(&mut r, 0, Route::Attack, Some(Card::Empty), Some(1));
    assert!(!r.apply(3, 0));
    assert_eq!(r.options(1).len(), 1);
    play(&mut r, 1, Route::Yield, None, None);
    r.hands[1] = vec![Card::Spare];
    play(&mut r, 1, Route::Aid, Some(Card::Spare), None);
    assert_eq!(r.sides[1].status, Status::Repaired);
    r.hands[2] = vec![Card::Go];
    play(&mut r, 2, Route::Aid, Some(Card::Go), None);
    assert_eq!(r.phase.actor(), Some(3));
}

#[test]
fn a_second_team_attack_reaches_the_partner_after_a_blitz_used_the_last_cards() {
    use Card::*;
    let mut r = rally(4, true);
    r.deck.pile.clear();
    for car in &mut r.sides {
        car.status = Status::Ready;
    }
    r.hands = vec![
        vec![Empty, Flat],
        vec![Station, Km25],
        vec![Km25, Km25],
        vec![Km25, Service],
    ];
    play(&mut r, 0, Route::Attack, Some(Empty), Some(1));
    play(&mut r, 1, Route::Blitz, Some(Station), None);
    for actor in 1..=3 {
        play(&mut r, actor, Route::Drive, Some(Km25), None);
    }
    play(&mut r, 0, Route::Attack, Some(Flat), Some(1));
    assert_eq!(r.phase.actor(), Some(3));
    play(&mut r, 3, Route::Blitz, Some(Service), None);
    assert_eq!(r.phase.actor(), Some(2));
    assert_eq!(r.frame().board.sides[1].score, 650);
}

#[test]
fn team_response_skips_an_empty_hand_once_the_stock_is_exhausted() {
    for (attacker, first, partner) in [(0, 1, 3), (3, 0, 2)] {
        for spare_card in [Card::Station, Card::Go] {
            let mut r = Rally::new(4, true, 9, attacker, false).unwrap();
            let target = first % 2;
            r.deck.pile.clear();
            r.sides[target].status = Status::Ready;
            r.hands[attacker] = vec![Card::Empty];
            r.hands[first].clear();
            r.hands[partner] = vec![spare_card, Card::Km25];
            play(
                &mut r,
                attacker,
                Route::Attack,
                Some(Card::Empty),
                Some(target),
            );
            assert_eq!(r.phase.actor(), Some(partner));
            assert!(!r.apply(first, 0));
            if spare_card == Card::Station {
                play(&mut r, partner, Route::Blitz, Some(Card::Station), None);
                assert_eq!(r.phase.actor(), Some(partner));
                assert_eq!(r.sides[target].status, Status::Ready);
            } else {
                play(&mut r, partner, Route::Yield, None, None);
                assert_eq!(r.sides[target].status, Status::Empty);
            }
        }
    }
}

#[test]
fn even_a_side_out_of_cards_must_confirm_an_attack() {
    for (count, teams) in [(2, false), (4, true)] {
        let mut r = rally(count, teams);
        r.deck.pile.clear();
        r.sides[1].status = Status::Ready;
        r.hands.iter_mut().for_each(Vec::clear);
        r.hands[0].push(Card::Stop);
        play(&mut r, 0, Route::Attack, Some(Card::Stop), Some(1));
        assert_eq!(r.phase.actor(), Some(1));
        assert_eq!(r.options(1).len(), 1);
        play(&mut r, 1, Route::Yield, None, None);
        assert_eq!(r.sides[1].status, Status::Stop);
        assert!(r.phase.actor().is_none());
    }
}

#[test]
fn a_blitz_at_stock_exhaustion_draws_only_available_cards() {
    for available in 0..=1 {
        let mut r = rally(3, false);
        r.deck.pile.truncate(available);
        r.hands[0] = vec![Card::Stop];
        r.hands[2] = vec![Card::Priority, Card::Km100];
        r.sides[2].status = Status::Ready;
        play(&mut r, 0, Route::Attack, Some(Card::Stop), Some(2));
        play(&mut r, 2, Route::Blitz, Some(Card::Priority), None);
        assert_eq!(r.hands[2].len(), 1 + available);
        assert_eq!(r.phase.actor(), Some(2));
        assert!(r.deck.pile.is_empty());
    }
}

#[test]
fn extension_is_a_separate_decision_that_can_be_declined_or_lost() {
    for route in [Route::Extend, Route::Finish] {
        let mut r = Rally::new(2, false, 12, 0, true).unwrap();
        r.hands[0] = vec![Card::Km100];
        r.sides[0].km = 675;
        r.sides[0].status = Status::Ready;
        r.sides[1].km = 650;
        let stock = r.deck.pile.len();
        play(&mut r, 0, Route::Drive, Some(Card::Km100), None);
        let b = r.frame().board;
        assert!(b.extending);
        assert_eq!(b.winner, None);
        assert_eq!(b.sides[0].score, 775);
        assert_eq!(b.remaining, stock);
        assert_eq!(r.options(0).len(), 2);
        play(&mut r, 0, route, None, None);
        let b = r.frame().board;
        if route == Route::Extend {
            assert_eq!((b.actor, b.goal, b.extended_by), (Some(1), 1000, Some(0)));
            assert_eq!(b.remaining, stock - 1);
            assert_eq!(b.sides[0].score, 775);
        } else {
            assert_eq!(
                (b.actor, b.winner, b.goal, b.extended_by),
                (None, Some(0), 700, None)
            );
            assert_eq!(b.sides[0].score, 1475);
        }
    }
    assert!(Rally::new(4, true, 2, 0, true).is_none());
}

#[test]
fn automated_play_always_terminates_with_valid_actions_and_distinct_hands() {
    for (count, teams, extension) in [
        (2, false, false),
        (2, false, true),
        (3, false, true),
        (4, false, false),
        (4, true, false),
    ] {
        for seed in 1..=64 {
            let mut r = Rally::new(count, teams, seed, seed as usize % count, extension).unwrap();
            loop {
                let frame = r.frame();
                let Some(actor) = frame.board.actor else {
                    assert!(frame.bot.is_none());
                    assert!(
                        frame.board.winner.is_some()
                            || (r.deck.pile.is_empty() && r.hands.iter().all(Vec::is_empty))
                    );
                    break;
                };
                assert!(frame.board.revision <= 130);
                assert!(
                    frame
                        .seats
                        .iter()
                        .enumerate()
                        .all(|(seat, p)| p.hand.len() <= 7
                            && (seat == actor || p.options.is_empty()))
                );
                let action = frame.bot.expect("every live actor has a legal move");
                assert!(r.apply(actor, action));
            }
        }
    }
}

#[test]
fn bots_take_the_counter_and_avoid_sacrificing_a_sure_victory() {
    let mut r = rally(2, false);
    r.hands[0] = vec![Card::Stop];
    r.hands[1] = vec![Card::Priority, Card::Km100];
    r.sides[1].status = Status::Ready;
    r.sides[1].km = 650;
    play(&mut r, 0, Route::Attack, Some(Card::Stop), Some(1));
    for action in [Route::Blitz, Route::Drive] {
        let frame = r.frame();
        let choice = frame.bot.unwrap();
        assert_eq!(frame.seats[1].options[choice].route, action);
        assert!(r.apply(1, choice));
    }
    assert_eq!(r.frame().board.winner, Some(1));
}

#[test]
fn the_active_hand_recommends_an_option_index_even_if_card_slots_are_sparse() {
    let mut r = rally(2, false);
    r.hands[0] = vec![Card::Km100, Card::Go, Card::Km50, Card::Priority];
    let frame = serde_json::to_value(r.frame()).unwrap();
    assert_eq!(frame["seats"][0]["preferred"], 1);
    assert_eq!(frame["seats"][0]["options"][1]["slot"], 3);
    assert!(frame["seats"][1].get("preferred").unwrap().is_null());
    assert_eq!(frame["bot"], 1);
}
