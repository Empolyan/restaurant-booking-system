import { useLingui } from '@lingui/react/macro'
import { Button } from 'react-aria-components'
import { setLocale } from '../i18n'
import { plainStyle } from './style'

export function LanguageButton() {
  const { i18n } = useLingui()
  const other = i18n.locale === 'pt' ? 'en' : 'pt'
  return (
    <Button
      onPress={() => setLocale(other)}
      lang={other === 'pt' ? 'pt-PT' : 'en'}
      className={plainStyle}
    >
      {other === 'pt' ? 'Português' : 'English'}
    </Button>
  )
}
