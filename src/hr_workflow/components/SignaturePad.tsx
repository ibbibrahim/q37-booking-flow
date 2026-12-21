import { SignaturePad as SharedSignaturePad } from '@/components/SignaturePad';
import { useHrLanguage } from '../context/HrLanguageContext';
import type { HrSignatureMethod } from '../types/hrApi';

interface Props {
  open: boolean;
  defaultName?: string;
  onCancel: () => void;
  onConfirm: (pngBlob: Blob, method: HrSignatureMethod) => void;
}

/** HR wrapper around the shared signature pad — supplies the translated strings. */
export function SignaturePad(props: Props) {
  const { t } = useHrLanguage();
  return (
    <SharedSignaturePad
      {...props}
      labels={{
        title: t('signContract'),
        hint: t('signContractHint'),
        draw: t('signDraw'),
        type: t('signType'),
        upload: t('signUpload'),
        clear: t('clear'),
        cancel: t('cancel'),
        confirm: t('signAndComplete'),
        confirming: t('scanning'),
        typedNamePlaceholder: t('fullName'),
        chooseFile: t('chooseFile'),
      }}
    />
  );
}
