// Palm facing the viewer. Each finger pivots at its own knuckle.
function cricketHand(value){
  const n=Number(value)
  if(!Number.isInteger(n)||n<1||n>6)return '?'
  const fingers=[[31,16,-9],[46,7,-2],[61,14,6],[76,27,13]].map(([x,y,angle],i)=>{
    const up=i<n
    return up
      ? `<rect x="${x-7.5}" y="${y}" width="15" height="${66-y}" rx="7.5" transform="rotate(${angle} ${x} 60)"/>`
      : `<rect x="${x-7.5}" y="${54+i}" width="15" height="${28-i*2}" rx="7"/>`
  })
  const thumb=n===5
    ? '<path d="M24 69 12 54C5 47 -2 54 3 64L20 93Q24 101 34 104" />'
    : '<path d="M24 92Q14 79 27 70L45 60Q53 56 56 64Q59 70 51 75L42 81Q44 91 37 95"/>'
  const palm=`<path d="M34 114V103Q21 95 23 76V61H84V78Q84 93 71 102V114Z"/>
    ${fingers.slice(0,n).join('')}
    <path stroke="none" d="M25 57H82V78Q81 97 64 99H36L25 87Z"/>
    <path d="M24 61V77M83 61V78"/>
    ${fingers.slice(n).join('')}${thumb}
    <path d="M43 87Q51 85 56 90" stroke="#ce754b" stroke-width="2.5" fill="none"/>`
  const six=`<path d="M29 113V96Q15 88 18 68L22 52Q27 43 33 39L41 14Q43 6 51 10Q59 15 55 32L51 44H75Q88 44 85 60L79 87Q77 96 69 100V113Z"/>
    ${[0,1,2,3].map(i=>`<rect x="${50+i}" y="${44+i*13}" width="${38-i*3}" height="14" rx="7"/>`).join('')}
    <path d="M27 55Q47 53 44 76" fill="none" stroke="#ce754b" stroke-width="3"/>`
  return `<svg viewBox="-3 0 105 128" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <g fill="#ffcc89" stroke="var(--ink)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
      ${n===6?six:palm}
      <rect x="26" y="103" width="51" height="20" rx="5" fill="var(--pc)"/>
      <path d="M32 109H70" stroke="white" opacity=".72"/>
    </g>
  </svg><b>${n}</b>`
}
