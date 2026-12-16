/** Stable identity palette shared by inputs, menus and composition graphics. */
export const COMPOUND_COLORS = {
 THC:'#74aa42',THCa:'#aaff00',CBD:'#589ac7',CBDa:'#79b7dd',
 CBN:'#a184c2',CBNa:'#baa1d5',CBG:'#d2a74e',CBGa:'#edc675',
 CBC:'#629f78',CBCa:'#92b69c',THCV:'#c583a8',Terpenes:'#47aba0',Other:'#9da2a9',
} as const;
export function compoundColor(identity:string):string {
 return COMPOUND_COLORS[identity as keyof typeof COMPOUND_COLORS] ?? COMPOUND_COLORS.Other;
}
