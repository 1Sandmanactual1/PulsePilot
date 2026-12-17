export type LoggedSet = {
  id: string;
  weightLb: number;
  reps: number;
  completed: boolean;
  comment?: string;
};

export type LoggedSetHistory = Record<string, LoggedSet[]>;
type SetFields = Pick<LoggedSet, "weightLb" | "reps">;
export type SetChange =
  | { type: "add"; set: LoggedSet }
  | { type: "add-many"; sets: LoggedSet[] }
  | { type: "edit"; id: string; fields: SetFields; expected?:SetFields }
  | { type: "toggle"; id: string }
  | { type: "comment"; id: string; comment: string }
  | { type: "delete"; id: string };

export function manualSetsKey(ownerId: string) {
  return `pulsepilot.manual-sets.v1.${encodeURIComponent(ownerId)}`;
}

export function sessionKey(date: string, exerciseName: string) {
  return `${date}::${exerciseName}`;
}

export function splitSessionKey(key: string) {
  const separator = key.indexOf("::");
  return separator < 0 ? [key, ""] : [key.slice(0, separator), key.slice(separator + 2)];
}

function validFields({ weightLb, reps }: SetFields) {
  return Number.isFinite(weightLb) && weightLb >= 0 && Number.isSafeInteger(reps) && reps >= 0;
}

function isLoggedSet(value: unknown): value is LoggedSet {
  if (!value || typeof value !== "object") return false;
  const set = value as LoggedSet;
  return typeof set.id === "string" && set.id.length > 0 && typeof set.completed === "boolean" &&
    (set.comment === undefined || typeof set.comment === "string") && validFields(set);
}

export function decodeManualSets(raw: string | null): LoggedSetHistory {
  if (raw === null) return {};
  const stored: unknown = JSON.parse(raw);
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) {
    throw new Error("Unrecognized workout history; the saved data was left unchanged.");
  }
  for (const [key, sets] of Object.entries(stored)) {
    const [date, name] = splitSessionKey(key);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !name || !Array.isArray(sets) || !sets.every(isLoggedSet) ||
      new Set(sets.map((set) => set.id)).size !== sets.length) {
      throw new Error("Unrecognized workout history; the saved data was left unchanged.");
    }
  }
  return stored as LoggedSetHistory;
}

export function applySetChange(history: LoggedSetHistory, key: string, change: SetChange): LoggedSetHistory {
  const existing = history[key] ?? [];
  let next: LoggedSet[];
  if(change.type==="add-many"){
    if(!change.sets.length||change.sets.length>300)throw Error("Select up to 300 sets to copy.");
    return change.sets.reduce((h,set)=>applySetChange(h,key,{type:"add",set}),history);
  }
  if (change.type === "add") {
    if (!isLoggedSet(change.set) || existing.some((set) => set.id === change.set.id)) {
      throw new Error("Could not add this set. No other sets were changed.");
    }
    next = [...existing, change.set];
  } else {
    if (!existing.some((set) => set.id === change.id)) throw new Error("That set no longer exists.");
    if (change.type === "edit" && !validFields(change.fields)) throw new Error("Enter valid weight and reps.");
    if(change.type==="edit"&&change.expected&&!existing.some(set=>set.id===change.id&&set.weightLb===change.expected!.weightLb&&set.reps===change.expected!.reps))throw Error("This set changed. Reopen its history before editing.");
    if (change.type === "comment" && (typeof change.comment!=="string"||change.comment.length>500))throw Error("Comments may contain up to 500 characters.");
    next = change.type === "delete" ? existing.filter((set) => set.id !== change.id)
      : existing.map((set) => set.id !== change.id ? set : change.type === "toggle"
        ? { ...set, completed: !set.completed }
        : change.type === "comment" ? { ...set, comment: change.comment || undefined } : { ...set, ...change.fields });
  }
  if (next.length) return { ...history, [key]: next };
  const result = { ...history };
  delete result[key];
  return result;
}

type ManualSetStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};
const writes = new Map<string, Promise<unknown>>();

export async function saveManualSetChange(storage: ManualSetStorage, ownerId: string, key: string, change: SetChange, firstCompleted?:()=>void, durable?: (prior:LoggedSetHistory,next:LoggedSetHistory)=>void, beforeWrite?:(prior:LoggedSetHistory)=>Promise<void>) {
  const storageKey = manualSetsKey(ownerId);
  const previous = writes.get(storageKey) ?? Promise.resolve();
  const mutate = async () => {
    const prior=decodeManualSets(await storage.getItem(storageKey));
    const next = applySetChange(prior, key, change);
    const [day]=splitSessionKey(key);
    const candidate=firstCompleted&&(change.type==="add"||change.type==="toggle")&&
      !Object.entries(prior).some(([k,sets])=>splitSessionKey(k)[0]===day&&sets.some(x=>x.completed))&&
      next[key]?.some(x=>x.completed);
    if(beforeWrite)await beforeWrite(prior);
    await storage.setItem(storageKey, JSON.stringify(next));
    if(candidate)firstCompleted();
    try{durable?.(prior,next);}catch{} // An optional after-save action cannot undo the durable set.
    return next;
  };
  const pending = previous.catch(() => undefined).then(async () => {
    // Web Locks serialize two open tabs where supported. The map handles native
    // and same-tab writes; each operation still re-reads the persisted snapshot.
    const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
    return locks ? await locks.request(storageKey, mutate) : await mutate();
  });
  writes.set(storageKey, pending);
  try {
    return await pending;
  } finally {
    if (writes.get(storageKey) === pending) writes.delete(storageKey);
  }
}
