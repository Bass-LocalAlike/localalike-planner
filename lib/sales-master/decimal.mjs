// Exact decimal arithmetic for reconciliation. No float conversion or rounding.
export function decimal(value){
 const match=String(value).match(/^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i);
 if(!match)throw Error('Invalid decimal');
 const exponent=Number(match[4]||0);if(Math.abs(exponent)>100)throw Error('Decimal exponent out of bounds');
 let scale=(match[3]||'').length-exponent;
 let coefficient=BigInt(match[2]+(match[3]||''))*(match[1]?-1n:1n);
 if(scale<0){coefficient*=10n**BigInt(-scale);scale=0;}
 return {coefficient,scale};
}
export function decimalText({coefficient,scale}){
 const negative=coefficient<0n;let text=(negative?-coefficient:coefficient).toString().padStart(scale+1,'0');
 if(scale)text=text.slice(0,-scale)+'.'+text.slice(-scale);
 text=text.replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,'');
 return (negative?'-':'')+text;
}
export function addDecimal(left,right){
 const a=decimal(left),b=decimal(right),scale=Math.max(a.scale,b.scale);
 return decimalText({coefficient:a.coefficient*10n**BigInt(scale-a.scale)+b.coefficient*10n**BigInt(scale-b.scale),scale});
}
