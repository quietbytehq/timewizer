//! Lessons (milestone 3): who teaches what to whom, how often, and where.
use crate::master::{Class, MasterData, TimeOffCell};
use crate::model::{Issue, SchoolSetup, Shift};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

/// One class taking part in a lesson, either as a whole or one group of it.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct LessonPart {
    pub class_id: String,
    /// None = the whole class.
    #[serde(default)]
    pub group_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct Lesson {
    pub id: String,
    pub subject: String,
    #[serde(default)]
    pub teachers: Vec<String>,
    #[serde(default)]
    pub parts: Vec<LessonPart>,
    /// Periods in a row per session: 1 = single, 2 = double, 3 = triple, up to `block_limit`.
    pub periods_per_card: u32,
    /// Sessions per week.
    pub cards_per_week: u32,
    /// Rooms this lesson may use. Empty = the class's home room / any room.
    #[serde(default)]
    pub rooms: Vec<String>,
}

/// One session of a lesson that will later be placed on the timetable.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Card {
    pub lesson_id: String,
    /// 1-based number of this session within the week.
    pub number: u32,
    pub length: u32,
}

pub fn generate_cards(lessons: &[Lesson]) -> Vec<Card> {
    lessons
        .iter()
        .flat_map(|l| {
            (1..=l.cards_per_week).map(move |n| Card { lesson_id: l.id.clone(), number: n, length: l.periods_per_card })
        })
        .collect()
}

/// The longest block (periods in a row in one session) any school may use.
pub const LONGEST_BLOCK: u32 = 6;
/// Blocks up to this length were always allowed, so a lesson that was valid before stays valid.
pub const ALWAYS_ALLOWED_BLOCK: u32 = 3;

/// Periods in the longest working day of a shift (None if it has no working day with periods).
pub fn longest_day(s: &SchoolSetup, sh: &Shift) -> Option<u32> {
    (0..s.days.len())
        .filter(|&d| s.days[d].working && sh.days.get(d).map_or(false, |p| !p.is_empty()))
        .map(|d| sh.days[d].len() as u32)
        .max()
}

/// The longest session a lesson of this shift may have: 6, or the periods of the shift's longest
/// working day if that is smaller, but never less than 3. A block is only placed on the days it fits
/// (a short Friday is skipped, and Check before building says so). The editor, the checks, the solver
/// and import all use this one rule.
pub fn block_limit_for_shift(s: &SchoolSetup, sh: &Shift) -> u32 {
    longest_day(s, sh).unwrap_or(LONGEST_BLOCK).min(LONGEST_BLOCK).max(ALWAYS_ALLOWED_BLOCK)
}

/// The shift a lesson runs in (that of its first class), if it has one.
pub fn lesson_shift<'a>(s: &'a SchoolSetup, l: &Lesson) -> Option<&'a Shift> {
    let class = l.parts.iter().find_map(|p| s.master.classes.iter().find(|c| c.id == p.class_id))?;
    s.shifts.iter().find(|x| x.id == class.shift)
}

/// The longest session this lesson may have. Without a class yet, the smallest limit of the school's shifts.
pub fn block_limit(s: &SchoolSetup, l: &Lesson) -> u32 {
    match lesson_shift(s, l) {
        Some(sh) => block_limit_for_shift(s, sh),
        None => s.shifts.iter().filter(|x| x.enabled).map(|sh| block_limit_for_shift(s, sh)).min().unwrap_or(LONGEST_BLOCK),
    }
}

/// "single", "double", "triple", "4-period block".
pub fn block_name(len: u32) -> String {
    match len {
        1 => "single".into(),
        2 => "double".into(),
        3 => "triple".into(),
        n => format!("{n}-period block"),
    }
}

/// Sessions longer than the school allows, in plain words. The limit and its reason are named.
pub fn validate_block_lengths(s: &SchoolSetup) -> Vec<Issue> {
    let mut out = Vec::new();
    for (i, l) in s.lessons.iter().enumerate() {
        let lim = block_limit(s, l);
        if l.periods_per_card > lim {
            let subject = s.master.subjects.iter().find(|x| x.id == l.subject).map_or("no subject", |x| x.name.trim());
            let why = match lesson_shift(s, l).and_then(|sh| longest_day(s, sh).map(|n| (sh, n))) {
                Some((sh, n)) if n < LONGEST_BLOCK => format!(
                    " (no working day of the {} shift has more than {n} periods)", sh.name.trim()),
                _ => String::new(),
            };
            out.push(err(format!(
                "Lesson {} ({subject}) has sessions of {} periods in a row, but a session can be at most {lim} periods long{why}. Choose a shorter session, or split it into two lessons.",
                i + 1, l.periods_per_card)));
        }
    }
    out
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Load {
    pub id: String,
    pub name: String,
    pub used: u32,
    pub available: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct LoadSummary {
    pub cards: u32,
    pub classes: Vec<Load>,
    pub teachers: Vec<Load>,
}

/// Periods in a shift on working days that are not forbidden by `off`.
pub(crate) fn free_slots(s: &SchoolSetup, shift: &Shift, off: &[TimeOffCell]) -> u32 {
    let mut n = 0;
    for (di, day) in s.days.iter().enumerate() {
        if !day.working {
            continue;
        }
        for pi in 0..shift.days.get(di).map_or(0, |p| p.len()) {
            let forbidden = off.iter().any(|c| {
                c.state == 2 && c.shift == shift.id && c.day as usize == di && c.period as usize == pi + 1
            });
            if !forbidden {
                n += 1;
            }
        }
    }
    n
}

pub(crate) fn class_used(c: &Class, lessons: &[Lesson]) -> u32 {
    let mut whole = 0;
    // Groups of one split can run side by side, so only the busiest group counts.
    let mut per_group: HashMap<&str, u32> = HashMap::new();
    for l in lessons {
        for p in l.parts.iter().filter(|p| p.class_id == c.id) {
            let n = l.periods_per_card * l.cards_per_week;
            match &p.group_id {
                None => whole += n,
                Some(g) => *per_group.entry(g.as_str()).or_default() += n,
            }
        }
    }
    let split: u32 = c
        .divisions
        .iter()
        .map(|d| d.groups.iter().map(|g| per_group.get(g.id.as_str()).copied().unwrap_or(0)).max().unwrap_or(0))
        .sum();
    whole + split
}

pub fn summarize(s: &SchoolSetup) -> LoadSummary {
    let m = &s.master;
    let classes = m
        .classes
        .iter()
        .map(|c| Load {
            id: c.id.clone(),
            name: c.name.clone(),
            used: class_used(c, &s.lessons),
            available: s.shifts.iter().find(|x| x.id == c.shift).map_or(0, |sh| free_slots(s, sh, &c.time_off)),
        })
        .collect();
    let teachers = m
        .teachers
        .iter()
        .map(|t| Load {
            id: t.id.clone(),
            name: t.name.clone(),
            used: s
                .lessons
                .iter()
                .filter(|l| l.teachers.contains(&t.id))
                .map(|l| l.periods_per_card * l.cards_per_week)
                .sum(),
            available: {
                let free: u32 = s
                    .shifts
                    .iter()
                    .filter(|sh| sh.enabled && t.shifts.contains(&sh.id))
                    .map(|sh| free_slots(s, sh, &t.time_off))
                    .sum();
                s.settings.max_per_week(t).map_or(free, |max| free.min(max))
            },
        })
        .collect();
    LoadSummary { cards: generate_cards(&s.lessons).len() as u32, classes, teachers }
}

fn err(message: String) -> Issue {
    Issue { level: "error".into(), message }
}

pub fn validate(lessons: &[Lesson], m: &MasterData) -> Vec<Issue> {
    let mut out = Vec::new();
    let subj = |id: &str| m.subjects.iter().find(|x| x.id == id);
    for (i, l) in lessons.iter().enumerate() {
        let label = format!(
            "Lesson {} ({})",
            i + 1,
            subj(&l.subject).map_or("no subject", |s| s.name.trim())
        );
        if subj(&l.subject).is_none() {
            out.push(err(format!("{label} has no subject.")));
        }
        if l.parts.is_empty() {
            out.push(err(format!("{label} has no class. Choose who attends it.")));
        }
        if l.teachers.is_empty() {
            out.push(Issue { level: "warning".into(), message: format!("{label} has no teacher yet.") });
        }
        if l.cards_per_week == 0 {
            out.push(err(format!("{label} must be held at least once a week.")));
        }
        if l.periods_per_card == 0 {
            out.push(err(format!("{label}: a session must be at least 1 period long.")));
        }
        for t in &l.teachers {
            if !m.teachers.iter().any(|x| &x.id == t) {
                out.push(err(format!("{label} uses a teacher who no longer exists.")));
            }
        }
        for r in &l.rooms {
            if !m.rooms.iter().any(|x| &x.id == r) {
                out.push(err(format!("{label} uses a room that no longer exists.")));
            }
        }
        let mut seen = HashSet::new();
        let mut shifts = HashSet::new();
        for p in &l.parts {
            let Some(c) = m.classes.iter().find(|c| c.id == p.class_id) else {
                out.push(err(format!("{label} uses a class that no longer exists.")));
                continue;
            };
            shifts.insert(c.shift.as_str());
            if let Some(g) = &p.group_id {
                if !c.divisions.iter().any(|d| d.groups.iter().any(|x| &x.id == g)) {
                    out.push(err(format!("{label}: a group of class \"{}\" no longer exists.", c.name.trim())));
                }
            }
            if !seen.insert((p.class_id.as_str(), p.group_id.as_deref())) {
                out.push(err(format!("{label} lists class \"{}\" more than once.", c.name.trim())));
            }
        }
        if shifts.len() > 1 {
            out.push(err(format!("{label} mixes classes from different shifts, so they can never meet.")));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::master::{Division, Group, Subject, Teacher};

    fn school() -> SchoolSetup {
        let mut s = SchoolSetup::default_new("T");
        s.master.subjects.push(Subject { id: "m".into(), name: "Maths".into(), short_name: "MA".into(), color: "#000".into() });
        s.master.teachers.push(Teacher { id: "t".into(), name: "A".into(), short_name: "A".into(), shifts: vec!["morning".into()], ..Default::default() });
        s.master.classes.push(Class {
            id: "c".into(), name: "5A".into(), short_name: "5A".into(), shift: "morning".into(),
            divisions: vec![Division { id: "d".into(), name: "Split".into(),
                groups: vec![Group { id: "g1".into(), name: "B".into() }, Group { id: "g2".into(), name: "G".into() }] }],
            ..Default::default()
        });
        s
    }
    fn lesson(parts: Vec<LessonPart>, ppc: u32, cpw: u32) -> Lesson {
        Lesson { id: "l".into(), subject: "m".into(), teachers: vec!["t".into()], parts, periods_per_card: ppc, cards_per_week: cpw, rooms: vec![] }
    }
    fn part(g: Option<&str>) -> LessonPart {
        LessonPart { class_id: "c".into(), group_id: g.map(Into::into) }
    }

    #[test]
    fn cards_are_made_per_session() {
        let c = generate_cards(&[lesson(vec![part(None)], 2, 3)]);
        assert_eq!(c.len(), 3);
        assert!(c.iter().all(|x| x.length == 2));
        assert_eq!(c[2].number, 3);
    }

    #[test]
    fn load_counts_periods_and_parallel_groups() {
        let mut s = school();
        let mut a = lesson(vec![part(None)], 1, 4);
        a.id = "a".into();
        let mut b = lesson(vec![part(Some("g1"))], 2, 2);
        b.id = "b".into();
        let mut c = lesson(vec![part(Some("g2"))], 1, 3);
        c.id = "c".into();
        s.lessons = vec![a, b, c];
        let sum = summarize(&s);
        assert_eq!(sum.cards, 9);
        // 4 whole-class + busiest group (4 periods)
        assert_eq!(sum.classes[0].used, 8);
        // 7 periods Mon-Thu + 5 on Friday = 33 in the default morning shift
        assert_eq!(sum.classes[0].available, 33);
        assert_eq!(sum.teachers[0].used, 11);
    }

    #[test]
    fn forbidden_slots_reduce_availability() {
        let mut s = school();
        s.master.teachers[0].time_off.push(TimeOffCell { shift: "morning".into(), day: 0, period: 1, state: 2 });
        s.master.teachers[0].time_off.push(TimeOffCell { shift: "morning".into(), day: 0, period: 2, state: 1 });
        assert_eq!(summarize(&s).teachers[0].available, 32);
    }

    #[test]
    fn catches_bad_lessons() {
        let s = school();
        let mut l = lesson(vec![], 4, 0);
        l.subject = "x".into();
        let m: Vec<String> = validate(&[l], &s.master).into_iter().map(|i| i.message).collect();
        assert!(m.iter().any(|x| x.contains("no subject")));
        assert!(m.iter().any(|x| x.contains("no class")));
        assert!(m.iter().any(|x| x.contains("at least once")));
        let mut z = lesson(vec![part(None)], 0, 1);
        z.id = "z".into();
        assert!(validate(&[z], &s.master).iter().any(|x| x.message.contains("at least 1 period")));
    }

    #[test]
    fn the_longest_block_is_six_or_the_longest_working_day() {
        let mut s = school();
        let l = lesson(vec![part(None)], 1, 1);
        // default morning shift: 7 periods Monday-Thursday, 5 on Friday. A short day does not lower the limit.
        assert_eq!(block_limit(&s, &l), 6);
        s.shifts[0].days[4].truncate(2); // a 2-period Friday: still 6 (the block goes on other days)
        assert_eq!(block_limit(&s, &l), 6);
        for d in 0..4 {
            s.shifts[0].days[d].truncate(5); // the longest day now has 5 periods
        }
        assert_eq!(block_limit(&s, &l), 5);
        for d in 0..5 {
            s.shifts[0].days[d].truncate(2); // every day 2 periods: never below 3
        }
        assert_eq!(block_limit(&s, &l), 3);
        // no class yet: the smallest limit of the school's shifts
        assert_eq!(block_limit(&s, &lesson(vec![], 1, 1)), 3);
        assert_eq!(block_name(2), "double");
        assert_eq!(block_name(4), "4-period block");
    }

    #[test]
    fn too_long_blocks_are_named_with_the_limit_and_why() {
        let mut s = school();
        s.lessons = vec![lesson(vec![part(None)], 5, 1)];
        assert!(validate_block_lengths(&s).is_empty());
        s.lessons[0].periods_per_card = 4;
        assert!(s.validate().iter().all(|i| i.level != "error"), "{:?}", s.validate());
        s.lessons[0].periods_per_card = 6; // longer than Friday (5): allowed, it goes on Monday-Thursday
        assert!(validate_block_lengths(&s).is_empty());
        s.lessons[0].periods_per_card = 7;
        let m = validate_block_lengths(&s);
        assert_eq!(m.len(), 1);
        assert_eq!(m[0].message, "Lesson 1 (Maths) has sessions of 7 periods in a row, but a session can be at most 6 periods long. Choose a shorter session, or split it into two lessons.");
        // no day long enough: refused, with the reason
        for d in 0..5 {
            s.shifts[0].days[d].truncate(5);
        }
        s.lessons[0].periods_per_card = 6;
        let m = validate_block_lengths(&s);
        assert_eq!(m.len(), 1);
        assert!(m[0].message.contains("6 periods in a row") && m[0].message.contains("at most 5 periods long"), "{}", m[0].message);
        assert!(m[0].message.contains("(no working day of the Morning shift has more than 5 periods)"), "{}", m[0].message);
    }

    #[test]
    fn valid_lesson_is_clean() {
        let s = school();
        assert!(validate(&[lesson(vec![part(Some("g1"))], 1, 3)], &s.master).is_empty());
    }
}
