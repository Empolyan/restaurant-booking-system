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
      <Label className="font-semibold">{label}</Label>
      <Input className="min-h-12 border-2 border-carob-soft bg-white px-3 py-2 data-invalid:border-danger" />
      {hint && (
        <Text slot="description" className="text-carob-soft">
          {hint}
        </Text>
      )}
      <FieldError className="font-semibold text-danger">{error}</FieldError>
    </AriaTextField>
  )
}
