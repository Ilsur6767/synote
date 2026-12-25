import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/source-serif-4";
import "./base.css";
export const metadata: Metadata = {
  title: "Synote — итоги встреч",
  description:
    "Из расшифровки встречи в краткое резюме и список задач с цитатами.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html: `try { document.documentElement.dataset.theme = localStorage.getItem('synote.theme') || 'light' } catch {}`,
          }}
        />
        {children}
      </body>
    </html>
  );
}
