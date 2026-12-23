import {
  FieldError,
  Input,
  Label,
  Text,
  TextArea,
  TextField as AriaTextField,
  type TextFieldProps,
} from 'react-aria-components'

interface Props extends TextFieldProps {
  label: string
  hint?: string
  error?: string | undefined
  /** Room for several lines. */
  multiline?: boolean
}

const box =
  'min-h-13 w-full rounded-lg border border-lime/45 bg-lime/5 px-4 transition-colors hover:border-lime/70 data-invalid:border-danger'

export function TextField({ label, hint, error, multiline, ...props }: Props) {
  return (
    <AriaTextField {...props} isInvalid={error !== undefined} className="flex flex-col gap-1.5">
      <Label className="font-medium">{label}</Label>
      {multiline ? <TextArea rows={2} className={`${box} resize-y py-3`} /> : <Input className={box} />}
      {hint && (
        <Text slot="description" className="text-lime-dim">
          {hint}
        </Text>
      )}
      <FieldError className="font-medium text-danger">{error}</FieldError>
    </AriaTextField>
  )
}
