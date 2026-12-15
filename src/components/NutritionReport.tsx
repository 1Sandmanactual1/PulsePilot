import { createElement, useMemo, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View, type DimensionValue } from "react-native";
import type { Nutrient } from "@/lib/guest-food";
import { localDay } from "@/lib/guest-workout";
import { buildNutritionReport, isReportDay, moveReportDay, reportMetrics } from "@/lib/nutrition-report";
import { radius, type GuestColors } from "@/theme/guest-theme";

type Rows = Parameters<typeof buildNutritionReport>[0];
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });
const labelDay = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
function formatted(date: string) {
  return labelDay.format(new Date(date + "T12:00:00Z"));
}

export function NutritionReport({ rows, colors, initialDay, unavailable }: {
  rows: Rows | undefined; colors: GuestColors; initialDay?: string; unavailable?: boolean;
}) {
  const today = localDay();
  const [selectedDay, setSelectedDay] = useState(() => isReportDay(initialDay) && initialDay <= today ? initialDay : "");
  const [days, setDays] = useState<1 | 7>(7);
  const [metric, setMetric] = useState<Nutrient>("calories");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [rowLimit, setRowLimit] = useState(5);
  const ending = selectedDay || today;
  const report = useMemo(() => buildNutritionReport(rows ?? [], ending, days, metric), [rows, ending, days, metric]);
  const { label, unit } = reportMetrics.find((v) => v.key === metric) ?? reportMetrics[0];
  const styles = makeStyles(colors);
  const peak = Math.max(1, ...report.days.map((day) => day.amount ?? 0));

  function resetDetails() { setExpanded(null); setRowLimit(5); }
  function chooseDay(value: string) {
    if (!isReportDay(value) || value > today || value < "1900-01-01") return;
    setSelectedDay(value === today ? "" : value); resetDetails();
  }
  function changePeriod(offset: number) {
    const next = moveReportDay(ending, offset * days);
    if (offset > 0 && next > today) chooseDay(today);
    else chooseDay(next);
  }
  function choice(name: string, onPress: () => void, chosen?: boolean, disabled = false) {
    return <Pressable key={name} accessibilityRole="button" accessibilityLabel={name}
      accessibilityState={{ selected: chosen, disabled }} aria-pressed={chosen} disabled={disabled}
      onPress={onPress} style={[styles.control, chosen && styles.chosen, disabled && styles.disabled]}>
        <Text style={[styles.controlText, chosen && styles.chosenText]}>{name}</Text>
      </Pressable>;
  }
  return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.title}>Nutrition report</Text>
    <Text style={styles.muted}>Choose a nutrient to see how much you logged and which foods contributed most.</Text>
    <View style={styles.controls} accessibilityLabel="Nutrition report period">
      {choice("Day",()=>{setDays(1);resetDetails();},days === 1)}
      {choice("7 days",()=>{setDays(7);resetDetails();},days === 7)}
    </View>
    <View style={styles.controls} accessibilityLabel="Nutrition report metric">
      {reportMetrics.map((m) => choice(m.label,()=>{setMetric(m.key);resetDetails();},m.key === metric))}
    </View>
    <View style={styles.controls}>
      {choice("Previous period",()=>changePeriod(-1),undefined,ending <= moveReportDay("1900-01-01", days-1))}
      {choice("Next period",()=>changePeriod(1),undefined,ending === today)}
      {ending !== today ? choice("Return to today",()=>chooseDay(today)) : null}
    </View>
    {Platform.OS === "web" ? <View style={styles.controls}>
      {createElement("label",{ htmlFor:"nutrition-report-date",style:{fontWeight:700,color:colors.text}}, "Period ending")}
      {createElement("input",{
        id:"nutrition-report-date",type:"date",min:"1900-01-01",max:today,value:ending,
        onChange:(event: {currentTarget:{value:string}})=>chooseDay(event.currentTarget.value),
        style:{minHeight:42,boxSizing:"border-box",borderRadius:10,border:"1px solid "+colors.border,padding:"6px 10px",background:colors.surface,color:colors.text,colorScheme:colors.background === "#090F1D" ? "dark" : "light"}
      })}
    </View> : null}
    <Text accessibilityLiveRegion="polite" style={styles.value}>{days === 1 ? formatted(ending) : formatted(report.days[0].date) + " – " + formatted(ending)}</Text>
    {unavailable ? <Text accessibilityRole="alert" style={styles.muted}>The food diary couldn’t be read. Reload to try again.</Text> :
      rows === undefined ? <Text style={styles.muted}>Loading nutrition report…</Text> : <>
      <Text style={styles.value}>{report.total === null ? "No " + label.toLowerCase() + " amounts logged in this period" : "Logged total: " + number.format(report.total) + " " + unit}</Text>
      <Text style={styles.muted}>Logged amounts only. A day with no entries isn’t a zero-intake day.</Text>
      {days === 7 && report.hasEntries ? <View accessibilityLabel={label + " by date"}>
        {report.days.map((day) => <View key={day.date} style={styles.chartRow}>
          <View style={styles.chartLabel}>
            <Text style={styles.body}>{formatted(day.date)}</Text>
            <Text style={styles.muted}>{day.amount === null ? (day.meals ? "Amount unavailable" : "Not logged") : number.format(day.amount) + " " + unit}</Text>
          </View>
          {day.amount !== null ? <View style={styles.track} accessible={false}>
            <View style={[styles.bar,{width:(100 * (day.amount / peak) + "%") as DimensionValue}]} />
          </View> : null}
        </View>)}
      </View> : null}
      {report.undated > 0 ? <Text style={styles.muted}>{report.undated} older {report.undated === 1 ? "entry has" : "entries have"} no reliable date and {report.undated === 1 ? "is" : "are"} excluded from date-based reports.</Text> : null}
      {report.missing > 0 ? <Text style={styles.muted}>{report.missing} {report.missing === 1 ? "entry is" : "entries are"} missing this amount. The recorded total may be incomplete.</Text> : null}
      {report.importedTotals ? <Text style={styles.muted}>Imported meal totals count in your chart, but don’t identify individual foods.</Text> : null}
      <Text accessibilityRole="header" style={styles.heading}>Top foods by {label.toLowerCase()}</Text>
      {report.ranked.length ? report.ranked.slice(0,rowLimit).map((food)=>{
        const open=expanded === food.key;
        return <View key={food.key} style={styles.entry}>
          <Pressable accessibilityRole="button" accessibilityLabel={food.name + ", " + number.format(food.amount) + " " + unit}
            accessibilityState={{ expanded: open }} aria-expanded={open} onPress={()=>setExpanded(open ? null : food.key)} style={styles.food}>
            <Text style={[styles.body,styles.foodName]}>{food.name}</Text>
            <Text style={styles.value}>{number.format(food.amount)} {unit}</Text>
          </Pressable>
          {open ? <View style={styles.details}>
            {food.entries.slice(0,30).map((record,i)=><Text key={record.id+":"+i} style={styles.muted}>
              {formatted(record.date)}{record.meal ? " · " + record.meal : ""} · {number.format(record.amount)} {unit}
            </Text>)}
            {food.entries.length > 30 ? <Text style={styles.muted}>Showing 30 of {food.entries.length} entries. Choose a shorter period to narrow the list.</Text> : null}
          </View> : null}
        </View>;
      }) : <Text style={styles.muted}>{report.hasEntries ? "No positive amounts are recorded for this nutrient." : "No foods logged in this period."}</Text>}
      {report.ranked.length > rowLimit ? choice("Show more foods",()=>setRowLimit(rowLimit + 10)) : null}
    </>}
  </View>;
}

const makeStyles = (c: GuestColors) => StyleSheet.create({
  card:{backgroundColor:c.card,borderColor:c.border,borderWidth:1,borderRadius:radius.lg,padding:16,gap:10},
  title:{color:c.text,fontSize:21,fontWeight:"900"},
  heading:{color:c.text,fontSize:17,fontWeight:"800",marginTop:6},
  body:{color:c.text,fontSize:14,lineHeight:19},
  value:{color:c.text,fontSize:15,fontWeight:"800"},
  muted:{color:c.muted,fontSize:13,lineHeight:19},
  controls:{flexDirection:"row",flexWrap:"wrap",gap:6,alignItems:"center"},
  control:{paddingHorizontal:11,paddingVertical:8,minHeight:44,justifyContent:"center",alignSelf:"flex-start",borderRadius:10,borderColor:c.border,borderWidth:1,backgroundColor:c.surface},
  chosen:{backgroundColor:c.accentSoft,borderColor:c.accent},
  disabled:{opacity:0.6},
  controlText:{color:c.text,fontSize:13,fontWeight:"700"},
  chosenText:{color:c.accentDark},
  chartRow:{gap:3,paddingVertical:5},
  chartLabel:{flexDirection:"row",flexWrap:"wrap",justifyContent:"space-between",gap:4},
  track:{height:6,borderRadius:6,backgroundColor:c.surfaceMuted,overflow:"hidden"},
  bar:{height:6,borderRadius:6,backgroundColor:c.accent},
  entry:{borderTopColor:c.border,borderTopWidth:1},
  food:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:10,minHeight:44},
  foodName:{flex:1,fontWeight:"700"},
  details:{backgroundColor:c.surface,padding:10,borderRadius:10,gap:3}
});
