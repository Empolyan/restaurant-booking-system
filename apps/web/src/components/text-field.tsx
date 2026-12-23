import {
  FieldError,
  Input,
  Label,
  Text,
  TextField as AriaTextField,
  type TextFieldProps,
} from 'react-aria-components'

interface Props extends TextFieldProps {
  label: string
  hint?: string
  error?: string
}

export function TextField({ label, hint, error, ...props }: Props) {
  return (
    <AriaTextField {...props} isInvalid={error !== undefined} className="flex flex-col gap-1.5">
      <Label className="font-medium">{label}</Label>
      <Input className="min-h-13 rounded-lg border border-lime/45 bg-lime/5 px-4 transition-colors hover:border-lime/70 data-invalid:border-danger" />
      {hint && (
        <Text slot="description" className="text-lime-dim">
          {hint}
        </Text>
      )}
      <FieldError className="font-medium text-danger">{error}</FieldError>
    </AriaTextField>
  )
}
