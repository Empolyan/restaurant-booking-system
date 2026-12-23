import type { ReactNode } from 'react'
import { Label, Radio, RadioGroup, type RadioGroupProps } from 'react-aria-components'

interface ChoicesProps extends Omit<RadioGroupProps, 'children'> {
  label: string
  children: ReactNode
}

/** A question with few answers, all in view. One press or one arrow key picks. */
export function Choices({ label, children, ...props }: ChoicesProps) {
  return (
    <RadioGroup {...props} className="flex flex-col gap-1.5">
      <Label className="font-medium">{label}</Label>
      {children}
    </RadioGroup>
  )
}

export function Choice({ value, isDisabled, children }: { value: string; isDisabled?: boolean; children: ReactNode }) {
  return (
    <Radio
      value={value}
      isDisabled={isDisabled}
      className="grid min-h-11 cursor-pointer place-items-center rounded-lg border border-lime/30 tabular-nums transition-colors hover:border-lime/70 data-disabled:cursor-not-allowed data-disabled:border-lime/10 data-disabled:text-carob-soft data-disabled:line-through data-focus-visible:outline-2 data-focus-visible:outline-offset-2 data-focus-visible:outline-ochre data-selected:border-lime data-selected:bg-lime data-selected:text-carob"
    >
      {children}
    </Radio>
  )
}
