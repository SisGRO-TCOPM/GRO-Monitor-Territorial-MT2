
/* =========================================================
   GRO MONITOR TERRITORIAL MT2
   AUTENTICAÇÃO E CONTROLE DE ACESSO
   SUPORTE A FUNCIONAMENTO OFFLINE
   ========================================================= */

"use strict";

(function () {
  const supabaseClient = window.supabaseClient;

  const PROFILE_CACHE_KEY = "gro_mt2_perfil_autorizado";

  let liberarAplicativo;
  let perfilAtual = null;
  let verificandoAcesso = false;

  window.groAuthReady = new Promise((resolve) => {
    liberarAplicativo = resolve;
  });

  window.groCurrentProfile = null;

  /* =======================================================
     ESTILOS
     ======================================================= */

  const style = document.createElement("style");

  style.textContent = `
    #gro-auth-overlay {
      position: fixed;
      inset: 0;
      z-index: 999999;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: linear-gradient(145deg, #10283f, #1c4968);
      font-family: Arial, sans-serif;
    }

    #gro-auth-box {
      width: 100%;
      max-width: 390px;
      padding: 30px 25px;
      border-radius: 15px;
      background: #fff;
      box-shadow: 0 15px 45px rgba(0,0,0,.3);
      box-sizing: border-box;
    }

    #gro-auth-box h2 {
      margin: 0 0 8px;
      color: #173750;
      text-align: center;
      font-size: 23px;
    }

    #gro-auth-box .gro-auth-subtitle {
      margin: 0 0 25px;
      color: #64748b;
      text-align: center;
      font-size: 13px;
    }

    #gro-auth-box label {
      display: block;
      margin: 14px 0 6px;
      color: #263b50;
      font-size: 13px;
      font-weight: bold;
    }

    #gro-auth-box input {
      width: 100%;
      height: 44px;
      padding: 10px 12px;
      border: 1px solid #cbd5e1;
      border-radius: 7px;
      box-sizing: border-box;
      font-size: 15px;
    }

    #gro-auth-box input:focus {
      outline: 2px solid #3b82f6;
      border-color: #3b82f6;
    }

    #gro-auth-submit {
      width: 100%;
      height: 46px;
      margin-top: 22px;
      border: 0;
      border-radius: 7px;
      background: #17466b;
      color: white;
      font-size: 15px;
      font-weight: bold;
      cursor: pointer;
    }

    #gro-auth-submit:disabled {
      opacity: .6;
      cursor: wait;
    }

    #gro-auth-message {
      min-height: 18px;
      margin-top: 14px;
      color: #b42318;
      font-size: 13px;
      text-align: center;
      line-height: 1.4;
    }

    #gro-auth-footer {
      margin-top: 20px;
      color: #64748b;
      text-align: center;
      font-size: 11px;
    }

    #gro-user-bar {
      position: fixed;
      z-index: 99990;
      right: 12px;
      top: 12px;
      display: flex;
      align-items: center;
      gap: 10px;
      max-width: calc(100% - 24px);
      padding: 8px 10px;
      border-radius: 8px;
      background: #173750;
      color: white;
      box-shadow: 0 2px 8px rgba(0,0,0,.25);
      font-family: Arial, sans-serif;
      font-size: 12px;
    }

    #gro-user-info {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    #gro-logout {
      padding: 7px 10px;
      border: 1px solid rgba(255,255,255,.5);
      border-radius: 5px;
      background: transparent;
      color: white;
      cursor: pointer;
      font-size: 12px;
    }

    @media (max-width: 480px) {
      #gro-user-bar {
        top: 5px;
        right: 5px;
        font-size: 10px;
      }

      #gro-logout {
        padding: 6px;
        font-size: 10px;
      }
    }
  `;

  document.head.appendChild(style);

  /* =======================================================
     TELA DE LOGIN
     ======================================================= */

  const overlay = document.createElement("div");
  overlay.id = "gro-auth-overlay";

  overlay.innerHTML = `
    <div id="gro-auth-box">
      <h2>GRO Monitor Territorial MT</h2>

      <p class="gro-auth-subtitle">
        Acesso restrito aos policiais autorizados
      </p>

      <form id="gro-auth-form">
        <label for="gro-auth-email">E-mail</label>

        <input
          id="gro-auth-email"
          type="email"
          autocomplete="username"
          placeholder="Digite seu e-mail"
          required
        >

        <label for="gro-auth-password">Senha</label>

        <input
          id="gro-auth-password"
          type="password"
          autocomplete="current-password"
          placeholder="Digite sua senha"
          required
        >

        <button id="gro-auth-submit" type="submit">
          ENTRAR
        </button>

        <div id="gro-auth-message" role="alert"></div>
      </form>

      <div id="gro-auth-footer">
        PMMT · Sistema de uso restrito
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const form = document.getElementById("gro-auth-form");
  const emailInput = document.getElementById("gro-auth-email");
  const passwordInput = document.getElementById("gro-auth-password");
  const submitButton = document.getElementById("gro-auth-submit");
  const message = document.getElementById("gro-auth-message");

  function showMessage(text) {
    message.textContent = text;
  }

  function setLoading(loading) {
    submitButton.disabled = loading;
    submitButton.textContent = loading
      ? "VERIFICANDO..."
      : "ENTRAR";
  }

  /* =======================================================
     PERFIL AUTORIZADO SALVO NO APARELHO
     ======================================================= */

  function saveCachedProfile(profile) {
    try {
      const data = {
        id: profile.id,
        nome: profile.nome || "Usuário",
        perfil: profile.perfil,
        ativo: profile.ativo,
        autorizadoEm: new Date().toISOString()
      };

      localStorage.setItem(
        PROFILE_CACHE_KEY,
        JSON.stringify(data)
      );

    } catch (error) {
      console.warn(
        "Não foi possível salvar o perfil offline:",
        error
      );
    }
  }

  function readCachedProfile(userId) {
    try {
      const raw = localStorage.getItem(PROFILE_CACHE_KEY);

      if (!raw) return null;

      const profile = JSON.parse(raw);

      if (!profile || profile.id !== userId) {
        return null;
      }

      if (profile.ativo !== true) {
        return null;
      }

      if (
        profile.perfil !== "administrador" &&
        profile.perfil !== "policial"
      ) {
        return null;
      }

      return profile;

    } catch (error) {
      console.warn("Erro ao ler perfil offline:", error);
      return null;
    }
  }

  function clearCachedProfile() {
    localStorage.removeItem(PROFILE_CACHE_KEY);
  }

  /* =======================================================
     BARRA DO USUÁRIO
     ======================================================= */

  function showUserBar(profile) {
    const existing = document.getElementById("gro-user-bar");

    if (existing) existing.remove();

    const bar = document.createElement("div");
    bar.id = "gro-user-bar";

    const info = document.createElement("span");
    info.id = "gro-user-info";

    const displayName = profile.nome || "Usuário";

    const displayRole =
      profile.perfil === "administrador"
        ? "ADMINISTRADOR"
        : "POLICIAL";

    info.textContent =
      displayName + " · " + displayRole;

    const logoutButton = document.createElement("button");

    logoutButton.id = "gro-logout";
    logoutButton.type = "button";
    logoutButton.textContent = "SAIR";

    logoutButton.addEventListener("click", async () => {
      logoutButton.disabled = true;
      logoutButton.textContent = "SAINDO...";

      try {
        // O encerramento local também deve funcionar offline.
        clearCachedProfile();

        const { error } = await supabaseClient.auth.signOut({
          scope: "local"
        });

        if (error) {
          console.warn(
            "Aviso ao encerrar sessão:",
            error.message
          );
        }

        window.location.reload();

      } catch (error) {
        console.error("Erro ao sair:", error);

        // Mesmo sem internet, não mantém o perfil offline.
        window.location.reload();
      }
    });

    bar.appendChild(info);
    bar.appendChild(logoutButton);

    document.body.appendChild(bar);
  }

  /* =======================================================
     LIBERAR APLICATIVO
     ======================================================= */

  function authorizeApplication(profile, offline = false) {
    perfilAtual = profile;

    window.groCurrentProfile = profile;

    overlay.remove();

    showUserBar(profile);

    if (offline) {
      console.info(
        "Acesso autorizado pelo perfil local. Modo offline."
      );
    } else {
      console.info(
        "Acesso autorizado pelo Supabase:",
        profile.perfil
      );
    }

    liberarAplicativo(true);
  }

  /* =======================================================
     VALIDAR PERFIL NO SUPABASE
     ======================================================= */

  async function validateSession(session) {
    if (!session || !session.user) {
      return false;
    }

    const { data: profile, error } = await supabaseClient
      .from("perfis_usuarios")
      .select("id,nome,perfil,ativo")
      .eq("id", session.user.id)
      .maybeSingle();

    if (error) {
      console.error("Erro ao consultar perfil:", error);

      // Só utiliza o perfil salvo se o aparelho estiver offline.
      if (!navigator.onLine) {
        const cached = readCachedProfile(session.user.id);

        if (cached) {
          authorizeApplication(cached, true);
          return true;
        }
      }

      showMessage(
        "Não foi possível verificar seu cadastro. Verifique a conexão e tente novamente."
      );

      return false;
    }

    if (!profile) {
      clearCachedProfile();

      showMessage(
        "Usuário sem cadastro de perfil autorizado. Procure o administrador."
      );

      return false;
    }

    if (profile.ativo !== true) {
      clearCachedProfile();

      showMessage(
        "Seu acesso está desativado. Procure o administrador."
      );

      return false;
    }

    if (
      profile.perfil !== "administrador" &&
      profile.perfil !== "policial"
    ) {
      clearCachedProfile();

      showMessage(
        "Seu perfil não possui autorização para acessar o sistema."
      );

      return false;
    }

    saveCachedProfile(profile);

    authorizeApplication(profile, false);

    return true;
  }

  /* =======================================================
     INICIALIZAÇÃO DA AUTENTICAÇÃO
     ======================================================= */

  async function startAuthentication() {
    if (!supabaseClient) {
      showMessage(
        "Conexão com o Supabase não encontrada. Atualize a página ou contate o administrador."
      );
      return;
    }

    try {
      const { data, error } =
        await supabaseClient.auth.getSession();

      if (error) {
        console.error("Erro ao recuperar sessão:", error);

        showMessage(
          "Não foi possível recuperar a sessão. Verifique a conexão."
        );

        return;
      }

      if (!data.session) {
        showMessage(
          navigator.onLine
            ? "Informe seu e-mail e sua senha para entrar."
            : "Sem conexão. É necessário ter realizado o primeiro acesso autorizado neste aparelho."
        );

        return;
      }

      await validateSession(data.session);

    } catch (error) {
      console.error("Erro na autenticação:", error);

      showMessage(
        "Não foi possível verificar sua sessão."
      );
    }
  }

  /* =======================================================
     LOGIN MANUAL
     ======================================================= */

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      showMessage("Informe seu e-mail e sua senha.");
      return;
    }

    if (!navigator.onLine) {
      showMessage(
        "O primeiro login ou uma nova autenticação exige conexão com a internet."
      );
      return;
    }

    setLoading(true);
    showMessage("");

    try {
      const { data, error } =
        await supabaseClient.auth.signInWithPassword({
          email,
          password
        });

      if (error) {
        showMessage(
          "Falha no login. Confira seu e-mail e sua senha."
        );

        console.warn(
          "Falha de autenticação:",
          error.message
        );

        return;
      }

      const authorized = await validateSession(data.session);

      if (!authorized) {
        await supabaseClient.auth.signOut({
          scope: "local"
        });
      }

    } catch (error) {
      console.error("Erro no login:", error);

      showMessage(
        "Erro de conexão. Tente novamente."
      );

    } finally {
      setLoading(false);
    }
  });

  /* =======================================================
     REVALIDAR QUANDO A INTERNET VOLTAR
     ======================================================= */

  async function revalidateOnlineAccess() {
    if (
      !navigator.onLine ||
      !supabaseClient ||
      verificandoAcesso
    ) {
      return;
    }

    verificandoAcesso = true;

    try {
      const { data, error } =
        await supabaseClient.auth.getSession();

      if (error) {
        console.warn(
          "Não foi possível recuperar a sessão para revalidação:",
          error
        );
        return;
      }

      if (!data.session) {
        clearCachedProfile();
        window.location.reload();
        return;
      }

      const { data: profile, error: profileError } =
        await supabaseClient
          .from("perfis_usuarios")
          .select("id,nome,perfil,ativo")
          .eq("id", data.session.user.id)
          .maybeSingle();

      if (profileError) {
        // Falha temporária de comunicação:
        // mantém o acesso offline já autorizado.
        console.warn(
          "Revalidação pendente. O acesso atual será mantido:",
          profileError
        );
        return;
      }

      const autorizado =
        profile &&
        profile.ativo === true &&
        (
          profile.perfil === "administrador" ||
          profile.perfil === "policial"
        );

      if (!autorizado) {
        clearCachedProfile();

        await supabaseClient.auth.signOut({
          scope: "local"
        });

        alert(
          "Acesso bloqueado. O cadastro não está mais autorizado no sistema."
        );

        window.location.reload();

        return;
      }

      saveCachedProfile(profile);

      perfilAtual = profile;
      window.groCurrentProfile = profile;

      showUserBar(profile);

      console.info(
        "Acesso revalidado com sucesso no Supabase."
      );

    } catch (error) {
      console.warn(
        "Falha temporária na revalidação:",
        error
      );

    } finally {
      verificandoAcesso = false;
    }
  }

  window.addEventListener(
    "online",
    revalidateOnlineAccess
  );

  /* =======================================================
     INICIAR
     ======================================================= */

  startAuthentication();

})();
