import { RouterProvider } from 'react-router';
import { ThemeProvider } from './providers/theme.provider';
import { SidebarConfigProvider } from './providers/sidebar.provider';
import { DialogProvider } from './providers/dialog.provider';
import { AuthProvider } from './providers/auth.provider';
import { LoadingProvider } from './providers/loading.provider';
import { router } from './router';
import { useEffect } from 'react';

function App() {
  useEffect(() => {
    document.title = import.meta.env.VITE_APP_NAME ?? 'Admin';
  });

  return (
    <LoadingProvider>
      <ThemeProvider
        defaultTheme="dark"
        storageKey={import.meta.env.VITE_THEME_LOCALSTORAGE_KEY}
      >
        <SidebarConfigProvider>
          <DialogProvider>
            <AuthProvider>
              <RouterProvider router={router} />
            </AuthProvider>
          </DialogProvider>
        </SidebarConfigProvider>
      </ThemeProvider>
    </LoadingProvider>
  );
}

export default App;
