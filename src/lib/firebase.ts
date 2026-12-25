import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

if (!firebaseConfig?.projectId || !firebaseConfig?.apiKey || !firebaseConfig?.authDomain) {
  console.error(
    'Thiếu cấu hình Firebase bắt buộc trong firebase-applet-config.json (projectId / apiKey / authDomain).'
  );
}

const app = initializeApp(firebaseConfig);

function createPersistentFirestore(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    // Fallback for environments where IndexedDB is unavailable or already initialized
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db: Firestore = createPersistentFirestore();
export const auth = getAuth(app);
auth.languageCode = 'vi';
export const googleProvider = new GoogleAuthProvider();

export {
  BOOTSTRAP_ADMIN_EMAIL,
  PRIMARY_OWNER_EMAIL,
  BOOTSTRAP_ADMIN_EMAILS,
  isBootstrapAdminEmail,
} from '../utils/rbacTools';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    phoneNumber?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export class VersionConflictError extends Error {
  public readonly expectedVersion: number;
  public readonly actualVersion: number;
  public readonly memberId: string;

  constructor(memberId: string, expectedVersion: number, actualVersion: number) {
    super(
      `Xung đột phiên bản trên hồ sơ ${memberId}: dữ liệu trên máy chủ đã ở phiên bản v${actualVersion} (bản anh đang sửa là v${expectedVersion}). Vui lòng tải lại dữ liệu mới nhất trước khi lưu.`
    );
    this.name = 'VersionConflictError';
    this.memberId = memberId;
    this.expectedVersion = expectedVersion;
    this.actualVersion = actualVersion;
  }
}

export function formatFriendlyCloudError(error: unknown, fallbackMessage?: string): string {
  if (error instanceof VersionConflictError) {
    return error.message;
  }
  const errObj = error as { code?: string; message?: string } | null;
  const code = typeof errObj?.code === 'string' ? errObj.code.toLowerCase() : '';
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const lower = `${code} ${raw}`.toLowerCase();
  const tableMatch = raw.match(/\[Bảng [^\]]+\]/);
  const tablePrefix = tableMatch ? `${tableMatch[0]} ` : '';

  if (lower.includes('auth/unauthorized-domain')) {
    const host =
      typeof window !== 'undefined' && window.location?.hostname
        ? window.location.hostname
        : 'tên miền hiện tại';
    return `Tên miền "${host}" chưa được cấp phép đăng nhập. Vui lòng thêm "${host}" vào Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (lower.includes('auth/operation-not-allowed')) {
    return 'Đăng nhập bằng Số điện thoại (SMS OTP) chưa được bật trên dự án Firebase. Quản trị viên cần vào Firebase Console → Authentication → Sign-in method → bật "Phone".';
  }
  if (lower.includes('auth/billing-not-enabled')) {
    return 'Dự án Firebase cần kích hoạt gói Blaze (hoặc thêm số điện thoại thử nghiệm trong Firebase Console → Authentication → Sign-in method → Phone) để gửi tin nhắn SMS OTP thực tế.';
  }
  if (lower.includes('auth/invalid-phone-number')) {
    return 'Số điện thoại không đúng định dạng. Vui lòng nhập số di động Việt Nam (ví dụ: 0912 345 678) hoặc kèm mã quốc gia (+84...).';
  }
  if (lower.includes('auth/invalid-verification-code')) {
    return 'Mã xác nhận 6 số không đúng. Vui lòng kiểm tra lại tin nhắn SMS và nhập chính xác 6 chữ số.';
  }
  if (lower.includes('auth/code-expired')) {
    return 'Mã xác nhận SMS đã hết hạn. Vui lòng bấm "Gửi lại mã" để nhận mã mới.';
  }
  if (lower.includes('auth/too-many-requests') || lower.includes('auth/quota-exceeded')) {
    return 'Số điện thoại này vừa yêu cầu gửi mã quá nhiều lần. Vui lòng đợi vài phút rồi thử lại.';
  }
  if (lower.includes('auth/captcha-check-failed')) {
    return 'Xác minh bảo mật reCAPTCHA chưa thành công. Vui lòng tải lại trang hoặc thử bấm gửi mã lại.';
  }
  if (lower.includes('auth/popup-blocked')) {
    return 'Trình duyệt đang chặn cửa sổ đăng nhập Google. Vui lòng cho phép pop-up cho trang này rồi bấm Đăng nhập lại.';
  }
  if (lower.includes('auth/popup-closed-by-user') || lower.includes('auth/cancelled-popup-request')) {
    return 'Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất.';
  }
  if (lower.includes('auth/network-request-failed')) {
    return 'Mất kết nối mạng khi đăng nhập. Vui lòng kiểm tra Wi-Fi/4G và thử lại.';
  }

  let pathSuffix = '';
  const pathMatch = raw.match(/"path"\s*:\s*"([^"]+)"/);
  if (pathMatch?.[1]) {
    pathSuffix = ` (đường dẫn: ${pathMatch[1]})`;
  }

  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return `${tablePrefix}Tài khoản chưa đủ quyền hoặc bản ghi vi phạm ràng buộc Firestore Rules${pathSuffix}. Vui lòng kiểm tra đăng nhập Quản trị viên hoặc gửi dòng [Bảng ...] để kỹ thuật xử lý.`;
  }
  if (lower.includes('quota exceeded') || lower.includes('resource-exhausted')) {
    return `${tablePrefix}Hạn mức đọc/ghi miễn phí trong ngày của cơ sở dữ liệu đám mây đã đạt trần. Hạn mức sẽ tự động đặt lại vào ngày hôm sau.`;
  }
  if (
    lower.includes('client is offline') ||
    lower.includes('network') ||
    lower.includes('unavailable') ||
    lower.includes('failed to get document')
  ) {
    return `${tablePrefix}Không thể kết nối máy chủ đám mây. Ứng dụng vẫn giữ dữ liệu trong bộ nhớ đệm cục bộ; vui lòng thử đồng bộ lại khi có mạng.`;
  }
  if (lower.includes('aborted') || lower.includes('failed-precondition')) {
    return `${tablePrefix}Có thao tác đồng thời đang diễn ra trên dữ liệu này. Vui lòng thử lại sau vài giây.`;
  }

  return `${tablePrefix}${fallbackMessage || 'Không thể đồng bộ dữ liệu lên đám mây lúc này. Vui lòng thử lại.'}`;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  if (error instanceof VersionConflictError) {
    throw error;
  }
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      phoneNumber: auth.currentUser?.phoneNumber,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
