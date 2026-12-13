import React from 'react'

/** 5×7 LED dot-matrix patterns matching the Workspace focus timer clock. */
const DIGITS: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '10000', '11110', '00001', '00001', '11110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  ':': ['00', '01', '01', '00', '01', '01', '00'],
}

export const DotMatrixClock: React.FC<{
  value: string
  className?: string
  color?: string
  offColor?: string
}> = ({ value, className = 'h-[30px]', color = '#17151C', offColor = 'rgba(23, 21, 28, 0.1)' }) => {
  const chars = value.split('')
  const step = 4.2
  const radius = 1.42
  const charGap = 4.2

  let totalCols = 0
  const positioned: { char: string; xOffset: number; cols: number }[] = []
  chars.forEach((ch, idx) => {
    const pattern = DIGITS[ch] ?? DIGITS['0']
    const cols = pattern[0].length
    positioned.push({ char: ch, xOffset: totalCols * step + idx * charGap, cols })
    totalCols += cols
  })

  const width = Math.max(10, totalCols * step + Math.max(0, chars.length - 1) * charGap)
  const height = 7 * step

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={`w-auto select-none ${className}`}
      role="img"
      aria-label={value}
    >
      {positioned.map(({ char, xOffset }, cIdx) => {
        const pattern = DIGITS[char] ?? DIGITS['0']
        return pattern.map((rowStr, r) =>
          rowStr.split('').map((bit, c) => (
            <circle
              key={`${cIdx}-${r}-${c}`}
              cx={xOffset + c * step + step / 2}
              cy={r * step + step / 2}
              r={radius}
              fill={bit === '1' ? color : offColor}
            />
          )),
        )
      })}
    </svg>
  )
}
