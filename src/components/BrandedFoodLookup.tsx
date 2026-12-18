import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { useGuestAppearance } from "./GuestAppearance";
import { GuestText as Text } from "./GuestFrame";
import { isFoodLabel, isProduct, portionTotals, type BrandedFoodLabel, type LabelProduct } from "../lib/branded-food-label";
import type { FoodStrings } from "../lib/guest-food";

type Props = { disabled: boolean; onOpen?: () => void; initiallyOpen?: boolean; onApply: (name: string, amounts: FoodStrings) => void };

class LookupFailure extends Error {
  constructor(readonly status: number) { super("Food lookup did not return a label"); }
}

export async function lookup(input: { action: "search"; query: string } | { action: "label"; fdcId: number }, signal: AbortSignal) {
  const response = await fetch("/api/food-data", { method: "POST", credentials: "same-origin", signal,
    headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
  if (!response.ok) throw new LookupFailure(response.status);
  return await response.json() as unknown;
}
export const errorMessage = (error: unknown) => error instanceof LookupFailure && error.status === 429
  ? "Packaged-food lookup is busy. You can still enter the label manually."
  : error instanceof LookupFailure && error.status === 400 ? "Try a brand, a product name, or a full barcode. You can also enter the label manually."
  : "Packaged-food lookup is unavailable. You can still enter the label manually.";

export function BrandedFoodLookup({ disabled, onOpen, initiallyOpen = false, onApply }: Props) {
  const { colors } = useGuestAppearance();
  const [open, setOpen] = useState(initiallyOpen);
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<LabelProduct[]>([]);
  const [product, setProduct] = useState<BrandedFoodLabel | null>(null);
  const [servings, setServings] = useState("1");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const current = useRef<AbortController | null>(null);

  function stop() {
    current.current?.abort();
    current.current = null;
    setPending(false);
  }
  useEffect(() => () => current.current?.abort(), []);
  const totals = product ? portionTotals(product.nutrients, servings) : null;

  async function search() {
    const term = query.trim();
    if (term.length < 3) { setNotice("Enter at least three characters from the package name or brand, or use its barcode."); return; }
    stop(); setRows([]); setProduct(null); setNotice(""); setPending(true);
    const request = new AbortController();
    current.current = request;
    try {
      const result = await lookup({ action: "search", query: term }, request.signal);
      if (current.current !== request) return;
      if (!result || typeof result !== "object" || !("products" in result) || !Array.isArray(result.products)) throw Error();
      const products = result.products.filter(isProduct).slice(0, 8);
      setRows(products);
      if (!products.length) setNotice("No matching packaged foods. Try another product name or enter the label manually.");
    } catch (error) {
      if (current.current === request) setNotice(errorMessage(error));
    } finally {
      if (current.current === request) { current.current = null; setPending(false); }
    }
  }
  async function readLabel(candidate: LabelProduct) {
    stop(); setProduct(null); setNotice(""); setPending(true);
    const request = new AbortController();
    current.current = request;
    try {
      const result = await lookup({ action: "label", fdcId: candidate.fdcId }, request.signal);
      if (current.current !== request) return;
      if (!result || typeof result !== "object" || !("label" in result) || !isFoodLabel(result.label) || result.label.fdcId !== candidate.fdcId) throw Error();
      setProduct(result.label);
      setServings("1");
    } catch (error) {
      if (current.current === request) setNotice(errorMessage(error));
    } finally {
      if (current.current === request) { current.current = null; setPending(false); }
    }
  }

  const button = (label: string, press: () => void, unavailable = false) =>
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: disabled || unavailable }}
      disabled={disabled || unavailable} onPress={press} style={[styles.target, {
        backgroundColor: colors.surfaceMuted, opacity: disabled || unavailable ? 0.55 : 1
      }]}><Text>{label}</Text></Pressable>;
  const inputStyle = [styles.target, { borderWidth: 1, borderColor: colors.border, color: colors.text }];
  return <View style={styles.panel}>
    {button(open ? "Close packaged-food lookup" : "Find packaged food", () => {
      if (!open) onOpen?.();
      stop(); setOpen(!open); setProduct(null); setNotice(""); setRows([]);
    })}
    {open ? <>
      <Text>Search by brand, product name, or the full barcode. Review the serving size and calories before adding anything to your diary. If the label differs, enter it manually. Source: USDA FoodData Central, October 29, 2026.</Text>
      <TextInput accessibilityLabel="Packaged food or brand" value={query} onChangeText={(value) => {
        stop(); setQuery(value); setRows([]); setProduct(null); setNotice("");
      }} placeholder="Brand, food name, or barcode" placeholderTextColor={colors.muted}
        style={inputStyle} editable={!disabled} maxLength={80} returnKeyType="search" onSubmitEditing={() => {
          if (!disabled && !pending) void search();
        }} />
      {button(pending ? "Looking up label…" : "Search USDA labels", () => { void search(); }, pending)}
      {notice ? <Text accessibilityLiveRegion="polite">{notice}</Text> : null}
      {rows.map((row) => <View key={row.fdcId}>
        {button([row.description, row.brand || "Brand not listed", row.market, row.barcode ? `UPC ${row.barcode}` : ""]
          .filter(Boolean).join(" · "), () => { void readLabel(row); }, pending)}
      </View>)}
      {product ? <View style={styles.panel}>
        <Text accessibilityRole="header">{product.description} · {product.brand || "Brand not listed"}</Text>
        <Text>USDA FoodData Central label{product.published ? ` · published ${product.published}` : ""}</Text>
        {!product.nutrients ? <Text>This record is missing a current usable serving or all four per-serving values. Use your package label to enter them manually.</Text> : <>
          <Text>One labeled serving: {product.serving}. Enter how many of these servings you ate.</Text>
          <TextInput accessibilityLabel="Label servings eaten" value={servings} onChangeText={setServings} editable={!disabled}
            style={inputStyle} keyboardType="decimal-pad" maxLength={7} />
          {totals ? <Text accessibilityLiveRegion="polite">{totals.calories} kcal · {totals.protein} g protein · {totals.carbohydrates} g carbohydrates · {totals.fat} g fat for this portion</Text>
            : <Text>Enter a positive number up to 100 servings with up to three decimal places.</Text>}
          {button("Use label amounts in diary form", () => {
            if (!totals || disabled) return;
            const name = [product.brand, product.description].filter(Boolean).join(" · ").slice(0, 120);
            onApply(name, totals);
            stop(); setOpen(false); setProduct(null); setRows([]); setQuery(""); setNotice("");
          }, !totals)}
        </>}
      </View> : null}
    </> : null}
  </View>;
}

const styles = StyleSheet.create({
  panel: { gap: 8 }, target: { minHeight: 44, padding: 10, borderRadius: 8, justifyContent: "center" }
});
