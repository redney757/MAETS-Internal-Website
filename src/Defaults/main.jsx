import { StrictMode } from 'react' // Enables React development checks.
import { createRoot } from 'react-dom/client' // Provides the React DOM root API.
import '../Design/index.css' // Loads global styles.
import App from './App' // Imports the main application component.
import { BrowserRouter } from 'react-router' // Enables client-side routing.
import { AuthProvider } from '../../Context/Context' // Provides authentication context.
import '../assets/icons.js' // Loads the application's icon assets.

createRoot(document.getElementById('root')).render( // Mounts the app in the root HTML element.
  <StrictMode> {/* Wraps the app in React development checks. */}
    <BrowserRouter> {/* Makes routing available to the app. */}
      <AuthProvider> {/* Makes authentication state available. */}
        <App /> {/* Renders the main application. */}
      </AuthProvider> {/* Closes the authentication provider. */}
    </BrowserRouter> {/* Closes the router. */}
  </StrictMode>, // Closes the strict mode wrapper.
) // Completes the render call.
