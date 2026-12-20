import './globals.css';
import { AuthProvider } from '../components/auth-provider';

export const metadata = {
  title: 'BloodLink — Blood Bank Management',
  description: 'A connected workspace for donors, blood banks and hospitals.'
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
