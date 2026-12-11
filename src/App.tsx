import { useMatch } from "react-router-dom";
import PoliceMascot from "./components/common/PoliceMascot";
import AppRoutes from "./routes/AppRoutes";

function App() {
  const isLogin = useMatch("/login/*");
  const isRoleSelection = useMatch("/select-role");
  // "/" is the public intro page (signed-in users are redirected away from it).
  const isIntro = useMatch("/");
  return (
    <>
      <AppRoutes />
      {isLogin || isRoleSelection || isIntro ? null : <PoliceMascot />}
    </>
  );
}

export default App;
