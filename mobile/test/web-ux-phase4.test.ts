import fs from 'fs';
import path from 'path';
import { validateImageFile, pickPropertyImage } from '../src/utils/imagePicker';
import { safeBack } from '../src/utils/navigation';

export async function runWebUxPhase4Tests(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const indexSrc = fs.readFileSync(path.join(__dirname, '../app/index.tsx'), 'utf8');
    const layoutSrc = fs.readFileSync(path.join(__dirname, '../app/_layout.tsx'), 'utf8');
    const dialogSrc = fs.readFileSync(path.join(__dirname, '../src/components/ui/AppDialog.tsx'), 'utf8');
    const gallerySrc = fs.readFileSync(path.join(__dirname, '../src/components/property/ImageGallery.tsx'), 'utf8');
    const pickerSrc = fs.readFileSync(path.join(__dirname, '../src/utils/imagePicker.ts'), 'utf8');
    const hostCtxSrc = fs.readFileSync(path.join(__dirname, '../src/context/HostPropertiesContext.tsx'), 'utf8');

    // Req 1/2: web lands on public discovery, native keeps welcome
    if (!indexSrc.includes("Platform.OS === 'web'")) throw new Error('index route must branch on web platform');
    if (!indexSrc.includes("/(public)")) throw new Error('web unauthenticated landing must redirect to public discovery');
    if (!indexSrc.includes("/(auth)/welcome")) throw new Error('native welcome redirect must remain');

    // Req 3: themed web dialog system + provider mounted
    if (!dialogSrc.includes('AppDialogProvider')) throw new Error('AppDialogProvider missing');
    if (!dialogSrc.includes('appAlert')) throw new Error('appAlert bridge missing');
    if (!layoutSrc.includes('AppDialogProvider')) throw new Error('AppDialogProvider not mounted in root layout');
    if (fs.readFileSync(path.join(__dirname, '../app/(landlord)/property/[id]/photos.tsx'), 'utf8').includes('Alert.alert(')) {
      throw new Error('Alert.alert still present in photos screen');
    }

    // Req 4/5: browser-compatible picker + FormData upload handling + validation preserved
    if (!pickerSrc.includes("input.type = 'file'")) throw new Error('web file input picker missing');
    if (!pickerSrc.includes("accept = 'image/jpeg,image/png,image/webp'")) throw new Error('web picker accept filter missing');
    if (!pickerSrc.includes('MAX_IMAGE_FILE_SIZE_BYTES')) throw new Error('size limit missing');
    if (!hostCtxSrc.includes('file.webFile')) throw new Error('HostPropertiesContext must support web File/Blob FormData uploads');
    if (!hostCtxSrc.includes("formData.append('image', file.webFile, file.name)")) throw new Error('web FormData append missing');

    const ok = validateImageFile({ size: 1024, type: 'image/jpeg', name: 'a.jpg' });
    if (!ok.valid) throw new Error('valid jpeg should pass validation');
    const badType = validateImageFile({ size: 1024, type: 'application/pdf', name: 'a.pdf' });
    if (badType.valid) throw new Error('invalid mime should fail');
    const badSize = validateImageFile({ size: 6 * 1024 * 1024, type: 'image/png', name: 'big.png' });
    if (badSize.valid) throw new Error('oversized file should fail');

    // Native/test path still returns a picked sample image
    const picked = await pickPropertyImage({ presetIndex: 0 });
    if (picked.cancelled || !picked.file) throw new Error('native picker path should return a sample image');

    // Req 6: safe back fallback
    let replaced = '';
    let backed = 0;
    const fakeRouter = {
      back: () => { backed += 1; },
      replace: (href: string) => { replaced = href; },
      push: (_href: string) => {},
      canGoBack: () => false,
    };
    safeBack(fakeRouter, '/(public)');
    if (backed !== 0 || replaced !== '/(public)') throw new Error('safeBack should use fallback when cannot go back');

    replaced = '';
    backed = 0;
    const fakeRouter2 = { ...fakeRouter, canGoBack: () => true };
    safeBack(fakeRouter2, '/(public)');
    if (backed !== 1) throw new Error('safeBack should call back() when can go back');

    // Req 7: gallery responsive/desktop controls
    if (!gallerySrc.includes('useWindowDimensions')) throw new Error('gallery should use responsive window dimensions');
    if (!gallerySrc.includes("Platform.OS === 'web'")) throw new Error('gallery should render web nav controls conditionally');
    if (!gallerySrc.includes('Previous image') || !gallerySrc.includes('Next image')) throw new Error('gallery desktop nav controls missing');

    // Phase 5: production env guardrails present (no localhost/private LAN in prod)
    const envSrc = fs.readFileSync(path.join(__dirname, '../src/config/env.ts'), 'utf8');
    if (!envSrc.includes('EXPO_PUBLIC_API_URL')) throw new Error('env config must read EXPO_PUBLIC_API_URL');
    if (!envSrc.includes('https://')) throw new Error('env config must enforce https in production');
    if (!envSrc.includes('localhost/private LAN')) throw new Error('env config must block localhost/private LAN in production');

    return { name: 'Phase 4 web UX/responsive hardening', passed: true };
  } catch (error) {
    return { name: 'Phase 4 web UX/responsive hardening', passed: false, error: (error as Error).message };
  }
}
