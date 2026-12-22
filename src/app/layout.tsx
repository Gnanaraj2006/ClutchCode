import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { NavBar } from "@/components/nav-bar";
import { NavVisibility } from "@/components/nav-visibility";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ClutchCode — Competitive programming, under pressure",
  description:
    "Real-time 1v1 and 2v2 DSA battles. LeetCode-verified solves, live scoring, fair-play flags, and Elo rankings.",
  applicationName: "ClutchCode",
};

const themeScript = `try{var t=localStorage.getItem("clutchcode-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-full flex-col bg-canvas text-ink">
        <NavVisibility>
          <NavBar />
        </NavVisibility>
        <div className="flex flex-1 flex-col">{children}</div>
      </body>
    </html>
  );
}
