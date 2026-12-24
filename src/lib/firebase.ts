import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

function createPersistentFirestore(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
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
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const lower = raw.toLowerCase();

  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return 'Tài khoản chưa đủ quyền thực hiện thao tác này. Vui lòng kiểm tra trạng thái đăng nhập Ban Liên lạc hoặc xác thực thành viên.';
  }
  if (lower.includes('quota exceeded') || lower.includes('resource-exhausted')) {
    return 'Hạn mức đọc/ghi miễn phí trong ngày của cơ sở dữ liệu đám mây đã đạt trần. Hạn mức sẽ tự động đặt lại vào ngày hôm sau.';
  }
  if (
    lower.includes('client is offline') ||
    lower.includes('network') ||
    lower.includes('unavailable') ||
    lower.includes('failed to get document')
  ) {
    return 'Không thể kết nối máy chủ đám mây. Ứng dụng vẫn giữ dữ liệu trong bộ nhớ đệm cục bộ; vui lòng thử đồng bộ lại khi có mạng.';
  }
  if (lower.includes('aborted') || lower.includes('failed-precondition')) {
    return 'Có thao tác đồng thời đang diễn ra trên dữ liệu này. Vui lòng thử lại sau vài giây.';
  }

  return fallbackMessage || 'Không thể đồng bộ dữ liệu lên đám mây lúc này. Vui lòng thử lại.';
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

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();
