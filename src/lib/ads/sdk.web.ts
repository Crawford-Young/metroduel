import type { AdsSdk } from './sdk'

/**
 * Web stand-in for sdk.ts (Metro picks this file for web builds, which exist
 * only for previews and screenshots). The AdMob library is native-only and
 * can't be bundled for web, so there is no SDK: the controller degrades to
 * "no ads", as it does for any SDK failure.
 */
export async function loadAdsSdk(): Promise<AdsSdk> {
  throw new Error('AdMob is not available on web')
}
