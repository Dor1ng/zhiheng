import "./style.css";
export const metadata = { title: "知衡 · 体重管理测评" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
