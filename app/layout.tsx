import "./globals.css";
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import type React from "react";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "HTTP Log Analyzer - Web Traffic Operations Console",
  description:
    "Analyze Nginx and Apache access logs with traffic, response, referrer, and security intelligence in a professional operations dashboard.",
  generator: "Aldo Tobing",
  keywords: [
    "HTTP Log Analyzer",
    "Nginx logs",
    "Apache logs",
    "Server performance",
    "Traffic analysis",
    "Server monitoring",
  ],
  applicationName: "HTTP Log Analyzer",
  openGraph: {
    title: "HTTP Log Analyzer - Web Traffic Operations Console",
    description:
      "Analyze Nginx and Apache access logs with traffic, response, referrer, and security intelligence.",
    url: "https://nginx.aldotobing.online",
    siteName: "HTTP Log Analyzer",
    images: [
      {
        url: "https://nginx.aldotobing.online/assets/img/analyze.jpg",
        width: 1200,
        height: 630,
        alt: "Log Analyzer Dashboard",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "HTTP Log Analyzer - Web Traffic Operations Console",
    description:
      "Analyze Nginx and Apache access logs with traffic, response, referrer, and security intelligence.",
    images: ["https://nginx.aldotobing.online/assets/img/analyze.jpg"],
  },
  alternates: {
    canonical: "https://nginx.aldotobing.online",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <meta name="robots" content="index, follow" />
        <meta name="author" content="Aldo Tobing" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <link rel="icon" href="/favicon.ico" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebApplication",
              name: "HTTP Log Analyzer",
              url: "https://nginx.aldotobing.online",
              description:
                "Analyze Nginx and Apache access logs with traffic, response, referrer, and security intelligence.",
              applicationCategory: "Utility",
              operatingSystem: "All",
              keywords: [
                "HTTP Log Analyzer",
                "Nginx logs",
                "Apache logs",
                "Server performance",
                "Traffic analysis",
                "Server monitoring",
              ],
            }),
          }}
        />
      </head>
      <body className={`${inter.className} min-h-screen`}>{children}</body>
    </html>
  );
}
