// SPDX-License-Identifier: AGPL-3.0-or-later

use super::{Bonus, Car, Card, Course, Phase, Rally};

impl Bonus {
    fn total(self) -> u16 {
        self.victory
            + self.trumps
            + self.set
            + self.blitz
            + self.careful
            + self.shutout
            + self.extension
    }
}

impl Rally {
    // Recompute from the shared cars, never from the seat count or a client's score.
    pub(super) fn standings(&self) -> Vec<Car> {
        let mut sides = self.sides.clone();
        let unplaced = sides.iter().filter(|car| car.km == 0).count() as u16;
        for (id, car) in sides.iter_mut().enumerate() {
            let mut bonus = Bonus {
                trumps: 100 * car.trumps.len() as u16,
                set: if car.trumps.len() == 4 { 300 } else { 0 },
                // The rule text awards 200 in addition to the trump itself.
                blitz: 200 * car.blitz.len() as u16,
                ..Bonus::default()
            };
            if let Phase::Finished(winner) = self.phase {
                if winner == Some(id) {
                    bonus.victory = 400;
                    bonus.shutout = 500 * unplaced;
                    if !car.distances.contains(&Card::Km200) {
                        bonus.careful = 300;
                    }
                }
                if let Course::Extended(caller) = self.course
                    && (winner == Some(id) || (winner.is_none() && caller != id))
                {
                    bonus.extension = 200;
                }
            }
            car.bonus = bonus;
            car.score = car.km + bonus.total();
        }
        for i in 0..sides.len() {
            sides[i].rank = 1 + sides
                .iter()
                .filter(|car| car.score > sides[i].score)
                .count();
        }
        sides
    }
}
