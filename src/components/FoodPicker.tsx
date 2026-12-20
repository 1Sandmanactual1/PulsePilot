import type { SavedMealTemplate } from "../types/domain";
import { reviewableSavedMeal, savedMealAmounts } from "../lib/reviewed-saved-meal";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Modal, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { errorMessage, lookup } from "./BrandedFoodLookup";
import { useGuestAppearance } from "./GuestAppearance";
import { GuestText as Text } from "./GuestFrame";
import { isFoodLabel, isProduct, portionTotals, readFoodPortion, searchSummary, type BrandedFoodLabel, type FoodPortion, type LabelProduct } from "../lib/branded-food-label";
import { type FoodNumbers, type FoodStrings } from "../lib/guest-food";

import { foodHistoryOrders, previousPortionLabel, sortedFoodHistory, type FoodHistoryOrder, type RecentPickerFood } from "../lib/food-picker-history";

export type PickerFood = { id: string; name: string; amounts: FoodNumbers };
type Serving = { label: string; name: string; detail: string; nutrients: FoodNumbers | null };
type Tab = "Search" | "Recent" | "Saved foods" | "My Meals";
type Props = {
  busy: boolean;
  disabled?: boolean;
  destination: string;
  recent: RecentPickerFood[];
  throughDay: string;
  saved?: PickerFood[];
  savedMeals?: SavedMealTemplate[];
  onReviewMeal?:()=>void;
  onSaveMeal?:(meal:SavedMealTemplate)=>Promise<boolean>;
  error: string;
  manual: ReactNode;
  onManual: () => void;
  onClose: () => void;
  onSave: (name: string, amounts: FoodStrings, portion: FoodPortion) => void | Promise<void>;
};

const fmt = new Intl.NumberFormat(undefined, {maximumFractionDigits: 3});
function uniqueRecent(rows: PickerFood[]) {
  const seen = new Set<string>();
  return rows.filter(row => {
    if (!row.name.trim() || !portionTotals(row.amounts, "1")) return false;
    const key = [row.name.trim().toLowerCase(), ...Object.values(row.amounts)].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 16);
}
function fromLabel(row: BrandedFoodLabel): Serving {
  return { name: [row.brand,row.description].filter(Boolean).join(" · ").slice(0,120),
    label: row.serving, detail: "USDA FoodData Central · packaged-food label", nutrients: row.nutrients };
}

export function FoodPicker({busy,disabled=false,destination,recent,throughDay,saved,savedMeals,onReviewMeal,onSaveMeal,error,manual,onManual,onClose,onSave}:Props) {
  const {colors} = useGuestAppearance();
  const [tab,setTab]=useState<Tab>(Platform.OS==="web" ? "Search" : "Recent");
  const [historyOrder,setHistoryOrder]=useState<FoodHistoryOrder>("Most Recent");
  const [query,setQuery]=useState("");
  const [results,setResults]=useState<LabelProduct[]>([]);
  const [detail,setDetail]=useState<Serving>();
  const [reviewMeal,setReviewMeal]=useState<SavedMealTemplate>();
  const loggingMeal=useRef(false);
  const [amount,setAmount]=useState("1");
  const [pending,setPending]=useState(false);
  const [notice,setNotice]=useState("");
  const [isManual,setIsManual]=useState(false);
  const request = useRef<AbortController | null>(null);
  const quickOperation = useRef<AbortController | null>(null);
  const [quickId,setQuickId]=useState<number>();
  const blockedRef=useRef(false);
  const scroll = useRef<ScrollView>(null);
  const blocked=busy||disabled;
  blockedRef.current=blocked;
  useEffect(()=>()=>{request.current?.abort();quickOperation.current?.abort();quickOperation.current=null;},[]);
  function cancelQuick() {
    quickOperation.current?.abort();quickOperation.current=null;setQuickId(undefined);
  }
  function close() {
    if(busy||loggingMeal.current)return;
    abort();cancelQuick();onClose();
  }
  function abort() {request.current?.abort();request.current=null;setPending(false);}
  function backOrClose() {
    if(busy||loggingMeal.current)return;
    if(reviewMeal){setReviewMeal(undefined);onReviewMeal?.();return;}
    if(detail){setDetail(undefined);setNotice("");return;}
    close();
  }
  function chooseTab(next:Tab) {
    abort();cancelQuick();setTab(next);setNotice("");setDetail(undefined);setReviewMeal(undefined);
  }
  async function run(work: (signal: AbortSignal) => Promise<unknown>, apply:(value:unknown)=>void) {
    abort();setPending(true);setNotice("");
    const active = new AbortController(); request.current=active;
    try { const value=await work(active.signal); if(request.current===active)apply(value); }
    catch(e) { if(request.current===active)setNotice(errorMessage(e)); }
    finally { if(request.current===active){request.current=null;setPending(false);} }
  }
  function search() {
    if(blocked||pending||request.current||quickOperation.current)return;
    const term=query.trim();
    if(term.length<3){setNotice("Enter at least three characters or a full barcode.");return;}
    setResults([]);
    void run(signal=>lookup({action:"search",query:term},signal), payload=>{
      if(!payload||typeof payload!=="object"||!("products" in payload)||!Array.isArray(payload.products))throw Error();
      const rows=payload.products.filter(isProduct).slice(0,8);
      setResults(rows);
      if(!rows.length)setNotice("No matching packaged foods. Try a different name, or enter your food manually.");
    });
  }
  function select(value:Serving, initialAmount="1") {
    setAmount(initialAmount);setDetail(value);setNotice("");scroll.current?.scrollTo({y:0,animated:false});
  }
  function selectLabel(row:LabelProduct) {
    if(blocked||pending||request.current||quickOperation.current)return;
    void run(signal=>lookup({action:"label",fdcId:row.fdcId},signal), p=>{
      if(!p||typeof p!=="object"||!("label" in p)||!isFoodLabel(p.label)||p.label.fdcId!==row.fdcId)throw Error();
      select(fromLabel(p.label));
    });
  }
  async function quickAdd(row:LabelProduct) {
    if(blockedRef.current||request.current||quickOperation.current)return;
    const active=new AbortController();
    quickOperation.current=active;setQuickId(row.fdcId);setNotice("");
    try {
      const payload=await lookup({action:"label",fdcId:row.fdcId},active.signal);
      if(quickOperation.current!==active||blockedRef.current)return;
      if(!payload||typeof payload!=="object"||!("label" in payload)||!isFoodLabel(payload.label)||
          payload.label.fdcId!==row.fdcId)throw Error();
      const serving=fromLabel(payload.label);
      const label=serving.label.trim().slice(0,160);
      const fields=portionTotals(serving.nutrients,"1");
      if(!label||!fields||!serving.nutrients) {
        setNotice("A complete serving is not available for this food. Open its details or enter it manually.");
        return;
      }
      await onSave(serving.name,fields,{label,amount:1,perPortion:serving.nutrients});
    } catch(e) {
      if(quickOperation.current===active)setNotice(errorMessage(e));
    } finally {
      if(quickOperation.current===active){quickOperation.current=null;setQuickId(undefined);}
    }
  }
  function enterManually() {
    abort(); cancelQuick(); setDetail(undefined); setNotice(""); onManual(); setIsManual(true);
  }
  const key=(label:string,action:()=>void, selected=false, inactive=false, toggle=false)=>
    <Pressable accessibilityRole="button" accessibilityState={{disabled:inactive,selected}}
      aria-pressed={toggle?selected:undefined} disabled={inactive} onPress={action} style={[css.button,{backgroundColor:selected?colors.text:colors.surfaceMuted,borderColor:colors.border,opacity:inactive ? 0.5 : 1}]}>
      <Text style={{color:selected?colors.surface:colors.text,fontWeight:"700"}}>{label}</Text>
    </Pressable>;
  const item=(id:string,name:string,meta:string,action:()=>void)=>
    <Pressable key={id} accessibilityRole="button" disabled={blocked||pending}
      onPress={action} style={[css.result,{borderColor:colors.border,backgroundColor:colors.surfaceMuted}]}>
      <Text style={css.title}>{name}</Text>{meta?<Text style={{color:colors.muted}}>{meta}</Text>:null}
    </Pressable>;
  const tabs:Tab[] = [...(Platform.OS==="web"?["Search" as const]:[]),"Recent",...(saved?["Saved foods" as const]:[]),...(savedMeals&&onSaveMeal?["My Meals" as const]:[])];
  const totals=detail?portionTotals(detail.nutrients,amount):null;
  const history=useMemo(()=>tab==="Recent"?sortedFoodHistory(recent,throughDay,historyOrder):[],[tab,recent,throughDay,historyOrder]);
  const savedRows=tab==="Saved foods"?uniqueRecent(saved??[]):[];
  const meals=tab==="My Meals"&&Array.isArray(savedMeals)?savedMeals.filter(reviewableSavedMeal):[];
  async function logMeal() {
    if(!reviewMeal||!onSaveMeal||blockedRef.current||loggingMeal.current)return;
    loggingMeal.current=true;
    try {if(!await onSaveMeal(reviewMeal))setReviewMeal(undefined);}
    finally {loggingMeal.current=false;}
  }
  const resultRows=results.map(row=>{
    const summary=searchSummary(row.summary);
    const name=[row.brand,row.description].filter(Boolean).join(" ");
    const context=summary?`${summary.serving} · ${fmt.format(summary.calories)} kcal`:"";
    return {row,name,context};
  });
  const titleKey=(value:string)=>value.trim().replace(/\s+/g," ").toLowerCase();
  const input=[css.input,{borderColor:colors.border,color:colors.text,backgroundColor:colors.surface}];

  return <Modal visible animationType="none" onRequestClose={backOrClose}>
    <SafeAreaView style={{flex:1,backgroundColor:colors.surface}}>
      <ScrollView ref={scroll} contentContainerStyle={css.wrap} keyboardShouldPersistTaps="handled">
        <View style={css.row}>
          {detail||reviewMeal?key(reviewMeal?"Back to My Meals":"Back to food results",backOrClose,false,busy):key("Cancel food entry",close,false,busy)}
        </View>
        <Text accessibilityRole="header" style={css.heading}>{isManual?"Enter food manually":detail?"Serving details":reviewMeal?"Review saved meal":"Find a food"}</Text>
        <Text style={{color:colors.muted}}>{destination}</Text>
        {isManual ? manual : reviewMeal ? <>
          <Text accessibilityRole="header" style={css.title}>{reviewMeal.name}</Text>
          {reviewMeal.items.map(row=>{
            const portion=readFoodPortion(row.portion,savedMealAmounts(row));
            return <Text key={row.id}>{row.name} · {fmt.format(row.calories)} kcal
              {portion?` · ${portion.amount} × ${portion.label}`:" · Serving size not recorded"}</Text>;
          })}
          {key(busy?"Logging meal…":"Log saved meal",()=>void logMeal(),true,blocked)}
          {key("Cancel food entry",close,false,busy)}
        </>:detail ? <>
          <Text accessibilityRole="header" style={css.title}>{detail.name}</Text>
          <Text style={{color:colors.muted}}>{detail.detail}</Text>
          {detail.nutrients ? <>
            <Text>One portion: {detail.label}</Text>
            <Text>Number of portions</Text>
            <TextInput accessibilityLabel="Number of portions" value={amount} onChangeText={setAmount}
              style={input} editable={!blocked} keyboardType="decimal-pad" maxLength={7}/>
            <Text accessibilityLiveRegion="polite">{totals ?
              `${totals.calories} kcal · ${totals.protein} g protein · ${totals.carbohydrates} g carbs · ${totals.fat} g fat` :
              "Enter a positive amount up to 100 portions, with up to three decimal places."}</Text>
            {key(busy?"Adding…":"Add food to diary",()=>{if(totals&&detail.nutrients&&!blocked)onSave(detail.name,totals,{ label:detail.label.trim().slice(0,160), amount:Number(amount), perPortion:detail.nutrients });},true,!totals||blocked)}
          </>:<Text>This label does not provide all four usable serving values. Check the package and enter it manually.</Text>}
          {key("Enter manually",enterManually,false,busy)}
          {key("Cancel food entry",close,false,busy)}
        </>:<>
          <View style={css.row}>{tabs.map(v=><View key={v}>{key(v,()=>chooseTab(v),v===tab,blocked)}</View>)}</View>
          {tab==="Search"?<>
            <TextInput accessibilityLabel="Search food name, brand, or barcode" placeholder="Food, brand, or barcode"
              placeholderTextColor={colors.muted} value={query} onChangeText={value=>{abort();cancelQuick();setResults([]);setNotice("");setQuery(value);}}
              style={input} maxLength={80} editable={!blocked} returnKeyType="search" onSubmitEditing={search}/>
            {key(pending?"Searching…":"Search foods",search,true,blocked||pending||quickId!==undefined)}
            <Text style={{color:colors.muted}}>USDA packaged foods. If you can’t find a match, use manual entry.</Text>
            {resultRows.map(({row,name,context},index)=>{
              const matches=resultRows.filter(item=>titleKey(item.name)===titleKey(name));
              const ambiguous=matches.length>1;
              const uniqueContext=context&&matches.filter(item=>titleKey(item.context)===titleKey(context)).length===1;
              const hint=ambiguous?[
                context?`listed ${context}`:"",
                !uniqueContext?`result ${index+1}`:""
              ].filter(Boolean).join(", "):"";
              return <View key={row.fdcId} style={[css.result,css.searchResult,{borderColor:colors.border,backgroundColor:colors.surfaceMuted}]}>
              <Pressable accessibilityRole="button" disabled={blocked||pending||quickId!==undefined} onPress={()=>selectLabel(row)} style={css.resultDetail}>
                <Text style={css.title}>{row.description}</Text>
                <Text style={{color:colors.muted}}>{[row.brand||"Brand not listed",context||"Serving details on selection"].join(" · ")}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Quick add one serving of ${name}${hint?`, ${hint}`:""}`}
                accessibilityState={{disabled:blocked||pending||quickId!==undefined,busy:quickId===row.fdcId}}
                disabled={blocked||pending||quickId!==undefined} onPress={()=>void quickAdd(row)}
                style={[css.quick,{borderColor:colors.border,backgroundColor:colors.surface}]}>
                <Text style={css.title}>{quickId===row.fdcId?"…":"+"}</Text>
              </Pressable>
            </View>;})}
          </>:tab==="Recent"?<>
            <Text accessibilityRole="header" style={css.title}>Food history</Text>
            <Text style={{color:colors.muted}}>Showing up to 16 food and portion matches from the 120 most recent individual entries logged on or before this date on this device.</Text>
            <View style={css.row}>{foodHistoryOrders.map(order=><View key={order}>
              {key(order,()=>setHistoryOrder(order),historyOrder===order,blocked,true)}
            </View>)}</View>
            {!history.length?<Text style={{color:colors.muted}}>No individual foods logged on or before this date.</Text>:null}
            {history.map(({row,portion})=>item(row.id,row.name,portion
              ?`${fmt.format(portion.amount)} × ${portion.label} · ${fmt.format(row.amounts.calories)} kcal logged`
              :`${fmt.format(row.amounts.calories)} kcal per previously logged portion`,
              ()=>select({name:row.name,label:portion?.label??previousPortionLabel,
                detail:portion&&portion.label!==previousPortionLabel?"From your own food diary · last logged amount":"From your own food diary · serving size not recorded",
                nutrients:portion?.perPortion??row.amounts},portion?String(portion.amount):"1")))}
          </>:tab==="My Meals"?<>
            <Text accessibilityRole="header" style={css.title}>Your saved meals</Text>
            {!meals.length?<Text style={{color:colors.muted}}>No saved meals available.</Text>:null}
            {meals.map(meal=>item(meal.id,meal.name,`${meal.items.length} ${meal.items.length===1?"food":"foods"}`,()=>{
              onReviewMeal?.();setReviewMeal(meal);scroll.current?.scrollTo({y:0,animated:false});
            }))}
          </>:<>
            {!savedRows.length?<Text style={{color:colors.muted}}>No saved foods yet.</Text>:null}
            {savedRows.map(row=>item(row.id,row.name,`${fmt.format(row.amounts.calories)} kcal per saved portion`,
              ()=>select({name:row.name,label:"saved portion",detail:"From your saved foods",nutrients:row.amounts})))}
          </>}
          {key("Enter manually",enterManually,false,busy)}
        </>}
        {notice?<Text accessibilityLiveRegion="polite">{notice}</Text>:null}
        {!isManual&&error?<Text accessibilityLiveRegion="polite" accessibilityRole="alert">{error}</Text>:null}
      </ScrollView>
    </SafeAreaView>
  </Modal>;
}

const css=StyleSheet.create({
  wrap:{gap:13,padding:16,paddingBottom:40,width:"100%",maxWidth:640,alignSelf:"center"},
  row:{flexDirection:"row",flexWrap:"wrap",gap:8},
  button:{borderWidth:1,minHeight:44,paddingVertical:10,paddingHorizontal:12,borderRadius:8,justifyContent:"center"},
  input:{minHeight:46,borderWidth:1,borderRadius:8,padding:11,fontSize:16,width:"100%"},
  result:{gap:4,minHeight:52,borderWidth:1,borderRadius:8,padding:12},
  searchResult:{flexDirection:"row",alignItems:"center",gap:8},
  resultDetail:{flex:1,minWidth:0,minHeight:44,justifyContent:"center",gap:4},
  quick:{minWidth:44,minHeight:44,alignItems:"center",justifyContent:"center",borderWidth:1,borderRadius:8},
  heading:{fontSize:25,fontWeight:"800"},title:{fontSize:16,fontWeight:"700"}
});
