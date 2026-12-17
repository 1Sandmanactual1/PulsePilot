import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useGuestAppearance } from "@/components/GuestAppearance";

const barbellIds = new Set([
  "flat-barbell-bench-press", "incline-barbell-bench-press", "decline-barbell-bench-press",
  "back-squat", "barbell-row", "barbell-shrug", "barbell-curl",
]);
export const supportsPlateLoad = (id?: string | null) => !!id && barbellIds.has(id);

// Integer thousandths avoid floating-point subtraction artifacts. Decimal weights only.
function milli(text: string) {
  const m = /^(\d{1,5})(?:\.(\d{1,3}))?$/.exec(text.trim());
  return m ? Number(m[1]) * 1000 + Number((m[2] ?? "").padEnd(3, "0")) : null;
}

type PlateInput = { size: string; count: string };
const MAX_SIZES = 8;
function plateBreakdown(rows: readonly PlateInput[], difference: number, unit: "lb" | "kg") {
  const inventory = new Map<number, number>();
  for (const {size,count} of rows) {
    if (!size.trim() && !count.trim()) continue;
    const weight = milli(size);
    if (!weight || !/^[1-9]\d?$/.test(count.trim()))
      return "Enter each plate size and its total count (1–99), or remove the row.";
    inventory.set(weight, (inventory.get(weight) ?? 0) + Number(count));
  }
  if (difference === 0) return "No plates needed.";
  if (!inventory.size) return null;
  const plates = [...inventory].sort(([a],[b]) => b-a).map(([weight,count]) => ({
    weight: weight*2, pairs: Math.floor(count/2),
  }));
  const failed = new Set<string>();
  const chosen: number[] = [];
  let budget = 8000;
  const search = (i: number, left: number): boolean => {
    if (left === 0) return true;
    if (i === plates.length || --budget <= 0) return false;
    const key = i+":"+left;
    if (failed.has(key)) return false;
    const {weight,pairs} = plates[i];
    for (let n = Math.min(pairs,Math.floor(left/weight)); n >= 0 && budget > 0; n--) {
      chosen[i] = n;
      if (search(i+1,left-n*weight)) return true;
      if (--budget <= 0) break;
    }
    failed.add(key);
    chosen.length=i;
    return false;
  };
  if (!search(0,difference)) return budget <= 0
    ? "Couldn't calculate with this list. Try fewer plate sizes or counts."
    : "No exact balanced combination with these plates.";
  return "Each side: "+plates.flatMap(({weight},i) => chosen[i]
    ? [chosen[i]+" × "+weight/2000+" "+unit] : []).join(" + ");
}

export function FitPlateLoad() {
  const { colors } = useGuestAppearance();
  const [open, setOpen] = useState(false);
  const [unit, setUnit] = useState<"lb" | "kg" | null>(null);
  const [bar, setBar] = useState("");
  const [target, setTarget] = useState("");
  const [plates,setPlates] = useState<PlateInput[]>([]);
  const start = () => { setUnit(null); setBar(""); setTarget(""); setPlates([]); setOpen(true); };
  const close = () => { setPlates([]); setOpen(false); };
  const b = milli(bar), t = milli(target);
  const error = b === null || t === null || b <= 0
    ? "Enter a positive bar weight and a total target weight, using up to three decimal places."
    : t < b ? "Target weight cannot be below the bar weight." : null;
  const button = (label: string, action: () => void, selected?: boolean) =>
    <Pressable accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={action} style={{minHeight:44,justifyContent:"center",paddingHorizontal:10,borderColor:colors.border,borderWidth:1,borderRadius:6}}>
      <Text style={{color:colors.text}}>{label}</Text>
    </Pressable>;
  const field = (label: string, value: string, change: (s: string) => void) =>
    <View><Text style={{color:colors.text}}>{label}</Text>
      <TextInput accessibilityLabel={label} value={value} onChangeText={change} keyboardType="decimal-pad"
        maxLength={12} style={{minHeight:44,borderWidth:1,borderColor:colors.border,paddingHorizontal:10,color:colors.text}} />
    </View>;
  return <>
    {button("Plate Calculator", start)}
    <Modal visible={open} transparent animationType="none" onRequestClose={close}>
      <View style={{flex:1,backgroundColor:"rgba(0,0,0,.55)",alignItems:"center",justifyContent:"center",padding:12}}>
        <View accessibilityViewIsModal style={{width:"100%",maxWidth:420,maxHeight:"90%",backgroundColor:colors.card,borderRadius:12}}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:14,gap:10}}>
            <Text accessibilityRole="header" style={{color:colors.text,fontSize:20}}>Plate Calculator</Text>
            <Text style={{color:colors.text}}>Choose a unit and enter the bar and target weights. Enter available plates only if you want an exact per-side breakdown.</Text>
            <View style={{flexDirection:"row",gap:8}}>
              {(["lb", "kg"] as const).map(u => <View key={u}>{button(u, () => {
                if (u !== unit) { setBar(""); setTarget(""); setPlates([]); setUnit(u); }
              }, unit === u)}</View>)}
            </View>
            {unit && <>
              {field("Bar weight (" + unit + ")", bar, setBar)}
              {field("Total target weight (" + unit + ")", target, setTarget)}
              <Text accessibilityLiveRegion="polite" style={{color:colors.text}}>
                {error ?? ((t! - b!) / 2000) + " " + unit + " of plates per side"}
              </Text>
              <Text style={{color:colors.text}}>Available plates (optional). Count all plates of each size, across both sides. Only pairs are used. Up to eight rows.</Text>
              {plates.map((row,i) => <View key={i} style={{gap:4}}>
                {field("Plate size "+(i+1)+" ("+unit+")",row.size,size=>setPlates(rows=>rows.map((r,j)=>i===j?{...r,size}:r)))}
                {field("Total count "+(i+1),row.count,count=>setPlates(rows=>rows.map((r,j)=>i===j?{...r,count}:r)))}
                {button("Remove plate row "+(i+1),()=>setPlates(rows=>rows.filter((_,j)=>i!==j)))}
              </View>)}
              {plates.length<MAX_SIZES?button("Add available plate",()=>setPlates(rows=>[...rows,{size:"",count:""}])):null}
              {!error?<Text accessibilityLiveRegion="polite" style={{color:colors.text}}>
                {plateBreakdown(plates,t! - b!,unit)}
              </Text>:null}
            </>}
            {button("Close plate calculator", close)}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </>;
}
