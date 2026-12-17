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

export function FitPlateLoad() {
  const { colors } = useGuestAppearance();
  const [open, setOpen] = useState(false);
  const [unit, setUnit] = useState<"lb" | "kg" | null>(null);
  const [bar, setBar] = useState("");
  const [target, setTarget] = useState("");
  const start = () => { setUnit(null); setBar(""); setTarget(""); setOpen(true); };
  const close = () => setOpen(false);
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
            <Text style={{color:colors.text}}>Choose a unit and enter the bar and target weights. This gives the total plate weight per side, not which plate sizes to use.</Text>
            <View style={{flexDirection:"row",gap:8}}>
              {(["lb", "kg"] as const).map(u => <View key={u}>{button(u, () => {
                if (u !== unit) { setBar(""); setTarget(""); setUnit(u); }
              }, unit === u)}</View>)}
            </View>
            {unit && <>
              {field("Bar weight (" + unit + ")", bar, setBar)}
              {field("Total target weight (" + unit + ")", target, setTarget)}
              <Text accessibilityLiveRegion="polite" style={{color:colors.text}}>
                {error ?? ((t! - b!) / 2000) + " " + unit + " of plates per side"}
              </Text>
            </>}
            {button("Close plate calculator", close)}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </>;
}
