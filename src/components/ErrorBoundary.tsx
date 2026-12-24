import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Đã xảy ra lỗi không mong muốn.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F9F7F2] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#E6E1D6] rounded-xl p-8 space-y-4">
            <h1 className="font-serif text-2xl font-semibold text-stone-900">
              Không thể hiển thị nội dung
            </h1>
            <p className="text-sm text-stone-600 leading-relaxed">
              Ứng dụng gặp sự cố tạm thời khi xử lý dữ liệu. Vui lòng tải lại trang để tiếp tục tra cứu Đinh Xuân Tộc Phả.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 text-sm font-medium rounded-lg bg-emerald-900 text-white hover:bg-emerald-800 transition-colors"
            >
              Tải lại trang
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
