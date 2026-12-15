/** Display/form text only; never round the saved load or use this for totals. */
const display=new Intl.NumberFormat(undefined,{maximumFractionDigits:2,useGrouping:false});
export function formatFitWeight(value:number){return display.format(value);}
export function draftFitWeight(value:number){return String(Number(value.toFixed(2)));}
