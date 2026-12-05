import "./globals.css";

export const metadata = {
  title: "Rectify — Thoughtful Job Outreach",
  description: "Discover publicly listed company contacts and prepare personalized, honest job outreach.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
