import type { FitNotesImportSummary, FitNotesWorkoutExerciseSummary, FitNotesWorkoutSession } from "@/types/domain";

type CsvRow = Record<string, string>;

// Prior unscoped imports have no recorded owner; only trust a per-account copy.
export function fitNotesStorageKey(accountId: string) {
  return `pulsepilot.fitnotes-summary.v2.${encodeURIComponent(accountId)}`;
}

function parseCsv(text: string) {
  const rows: string[][] = [];
  let current = "";
  let row: string[] = [];
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(current);
      current = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") {
        index += 1;
      }
      row.push(current);
      current = "";
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      continue;
    }

    current += char;
  }

  if (current.length > 0 || row.length > 0) {
    row.push(current);
    rows.push(row);
  }

  return rows;
}

function normalizeKey(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function toObjects(rows: string[][]): CsvRow[] {
  if (!rows.length) {
    return [];
  }

  const headers = rows[0].map((header) => header.trim());
  return rows.slice(1).map((values) => {
    const row: CsvRow = {};
    headers.forEach((header, headerIndex) => {
      row[header] = values[headerIndex]?.trim() ?? "";
    });
    return row;
  });
}

function getValue(row: CsvRow, keys: string[]) {
  const entries = Object.entries(row);
  for (const key of keys) {
    const match = entries.find(([rowKey]) => normalizeKey(rowKey) === normalizeKey(key));
    if (match?.[1]) {
      return match[1];
    }
  }

  return "";
}

function parseNumber(raw: string) {
  const normalized = raw.replace(/[^0-9.-]+/g, "");
  const value = Number(normalized);
  return Number.isFinite(value) ? value : 0;
}

function normalizeDate(raw: string) {
  const ymd = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T].*)?$/.exec(raw);
  const mdy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[ T].*)?$/.exec(raw);
  const parts = ymd ? [ymd[1], ymd[2], ymd[3]] : mdy ? [mdy[3], mdy[1], mdy[2]] : null;
  if (!parts) return null;
  const date = [parts[0], parts[1].padStart(2, "0"), parts[2].padStart(2, "0")].join("-");
  const parsed = new Date(`${date}T12:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null;
}

function weekdayFromDate(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
}

function weightInPounds(row: CsvRow) {
  const kg = getValue(row, ["Weight (kg)", "Load (kg)"]);
  if (kg) return Math.round(parseNumber(kg) * 2.2046226218 * 100) / 100;
  const lb = getValue(row, ["Weight (lb)", "Weight (lbs)", "Load (lb)", "Load (lbs)"]);
  if (lb) return parseNumber(lb);
  const generic = getValue(row, ["Weight", "Load"]);
  const unit = getValue(row, ["Weight Unit", "Weight Units", "Unit", "Units"]);
  if (/^(kg|kgs|kilogram|kilograms)$/i.test(unit) || /\b(?:kg|kgs|kilograms?)$/i.test(generic)) {
    return Math.round(parseNumber(generic) * 2.2046226218 * 100) / 100;
  }
  return parseNumber(generic);
}

function topCategoryForSession(exercises: FitNotesWorkoutExerciseSummary[]) {
  const counts = new Map<string, number>();
  exercises.forEach((exercise) => {
    counts.set(exercise.category, (counts.get(exercise.category) ?? 0) + exercise.setCount);
  });

  const sorted = [...counts.entries()].sort((left, right) => right[1] - left[1]);
  return sorted[0]?.[0] ?? "Mixed";
}

export function summarizeFitNotesCsv(fileName: string, text: string): FitNotesImportSummary {
  const rows = toObjects(parseCsv(text));
  const sessions = new Map<string, Map<string, FitNotesWorkoutExerciseSummary>>();
  const categoryCounts = new Map<string, number>();
  const weekdayCounts = new Map<string, number>();

  let importedRows = 0;
  rows.forEach((row) => {
    const rawDate = getValue(row, ["Date", "Workout Date", "Timestamp", "Day"]);
    const date = normalizeDate(rawDate);
    const exerciseName = getValue(row, ["Exercise", "Exercise Name", "Name"]);
    if (!date || !exerciseName) return;
    importedRows += 1;
    const category =
      getValue(row, ["Category", "Exercise Category", "Body Part", "Muscle Group"]) || "Uncategorized";
    const reps = parseNumber(getValue(row, ["Reps", "Rep Count"]));
    const weight = weightInPounds(row);
    const set = { weightLb: weight, reps };

    if (!sessions.has(date)) {
      sessions.set(date, new Map());
    }

    const workoutMap = sessions.get(date)!;
    const existing = workoutMap.get(exerciseName);
    if (existing) {
      existing.setCount += 1;
      existing.totalReps += reps;
      existing.topWeightLb = Math.max(existing.topWeightLb, weight);
      existing.sets?.push(set);
    } else {
      workoutMap.set(exerciseName, {
        exerciseName,
        category,
        setCount: 1,
        totalReps: reps,
        topWeightLb: weight,
        sets: [set]
      });
    }

    categoryCounts.set(category, (categoryCounts.get(category) ?? 0) + 1);
    const weekday = weekdayFromDate(date);
    weekdayCounts.set(weekday, (weekdayCounts.get(weekday) ?? 0) + 1);
  });

  if (!importedRows) throw new Error("No dated exercise rows were found in this CSV.");

  const recentSessions: FitNotesWorkoutSession[] = [...sessions.entries()]
    .sort((left, right) => right[0].localeCompare(left[0]))
    .map(([date, exerciseMap]) => {
      const exercises = [...exerciseMap.values()].sort((left, right) => right.setCount - left.setCount);
      return {
        id: `${date}-${exercises.length}`,
        date,
        weekday: weekdayFromDate(date),
        exerciseCount: exercises.length,
        topCategory: topCategoryForSession(exercises),
        exercises
      };
    });

  return {
    importedFileName: fileName,
    importedAt: new Date().toISOString(),
    totalRows: importedRows,
    totalSessions: sessions.size,
    topCategories: [...categoryCounts.entries()]
      .sort((left, right) => right[1] - left[1])
      .slice(0, 5)
      .map(([category, count]) => ({ category, count })),
    weekdayDistribution: [...weekdayCounts.entries()]
      .sort((left, right) => right[1] - left[1])
      .map(([weekday, count]) => ({ weekday, count })),
    recentSessions
  };
}
