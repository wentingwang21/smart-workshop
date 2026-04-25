import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import SessionPage from "./pages/SessionPage";
import SummaryPage from "./pages/SummaryPage";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/session/:sessionId" component={SessionPage} />
      <Route path="/summary/:sessionId" component={SummaryPage} />
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster
            theme="light"
            toastOptions={{
              style: {
                background: "#FFFFFF",
                border: "1px solid #DCD8E8",
                color: "#252320",
              },
            }}
          />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
