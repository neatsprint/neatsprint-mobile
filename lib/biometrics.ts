import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

export interface BiometricState {
  /** Hardware exists and at least one biometric is enrolled. */
  available: boolean;
  /** Friendly name for the prompt/UI: "Face ID", "Touch ID" or "biometrics". */
  label: string;
}

export async function biometricState(): Promise<BiometricState> {
  const [hasHardware, enrolled, types] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
    LocalAuthentication.supportedAuthenticationTypesAsync(),
  ]);
  const face = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
  const fingerprint = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);
  let label = 'biometrics';
  if (Platform.OS === 'ios') {
    label = face ? 'Face ID' : fingerprint ? 'Touch ID' : 'biometrics';
  } else if (fingerprint) {
    label = 'fingerprint';
  }
  return { available: hasHardware && enrolled, label };
}

/**
 * Gate the stored refresh token behind the OS biometric check.
 *
 * `disableDeviceFallback` is deliberate: cancelling the biometric prompt falls back to the
 * password form, never to the device PIN (MOBILE_GUIDE §2.3, SECURITY_REVIEW_P2 MOB-01).
 */
export async function unlockWithBiometrics(label: string): Promise<boolean> {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: `Unlock NeatSprint with ${label}`,
    cancelLabel: 'Use password',
    disableDeviceFallback: true,
    fallbackLabel: '',
  });
  return result.success;
}
