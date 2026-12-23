
/* =========================================================
   GRO MONITOR TERRITORIAL MT2
   AUTENTICAÇÃO, RECUPERAÇÃO DE SENHA,
   ACESSO OFFLINE E REVALIDAÇÃO
   ========================================================= */

"use strict";

(function () {
  const supabaseClient = window.supabaseClient;

  const PROFILE_CACHE_KEY = "gro_mt2_perfil_autorizado_v1";

  const APP_URL =
    "https://sisgro-tcopm.github.io/GRO-Monitor-Territorial-MT2/";

  let liberarAplicativo;
  let revalidando = false;
  let appLiberado = false;
  const initialAuthUrl = new URL(
  window.groInitialAuthUrl || window.location.href
);

let recoveryMode =
  initialAuthUrl.hash.includes("type=recovery") ||
  initialAuthUrl.hash.includes("type=invite") ||
  initialAuthUrl.searchParams.get("type") === "recovery" ||
  initialAuthUrl.searchParams.get("type") === "invite" ||
  initialAuthUrl.searchParams.has("code");
  window.groCurrentProfile = null;
  window.groOfflineAuth = false;
  window.groAccessRevoked = false;
  window.groPasswordRecovery = recoveryMode;

  window.groAuthReady = new Promise((resolve) => {
    liberarAplicativo = resolve;
  });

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
      line-height: 1.5;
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
      line-height: 1.5;
      overflow-wrap: anywhere;
    }

    #gro-auth-message.success {
      color: #16803c;
    }

    .gro-auth-link {
      display: block;
      width: 100%;
      margin-top: 15px;
      padding: 8px;
      border: 0;
      background: transparent;
      color: #17466b;
      font-size: 13px;
      font-weight: bold;
      cursor: pointer;
      text-decoration: underline;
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
     TELA DE AUTENTICAÇÃO
     ======================================================= */

  const overlay = document.createElement("div");
  overlay.id = "gro-auth-overlay";

  document.body.appendChild(overlay);

  function renderBox(content) {
    overlay.innerHTML = `
      <div id="gro-auth-box">
        ${content}
        <div id="gro-auth-footer">
          PMMT · Sistema de uso restrito
        </div>
      </div>
    `;
  }

  function showMessage(text, success = false) {
    const message = document.getElementById("gro-auth-message");

    if (!message) return;

    message.textContent = text;
    message.classList.toggle("success", success);
  }

  function setLoading(loading, text = "VERIFICANDO...") {
    const button = document.getElementById("gro-auth-submit");

    if (!button) return;

    button.disabled = loading;
    button.textContent = loading ? text : button.dataset.normalText;
  }

  function showLogin(text = "") {
    recoveryMode = false;
    window.groPasswordRecovery = false;

    renderBox(`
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

        <button id="gro-forgot-password" class="gro-auth-link" type="button">
          Esqueci minha senha
        </button>

        <div id="gro-auth-message" role="alert"></div>
      </form>
    `);

    const button = document.getElementById("gro-auth-submit");
    button.dataset.normalText = "ENTRAR";

    const form = document.getElementById("gro-auth-form");

    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      const email = document.getElementById("gro-auth-email").value.trim();
      const password = document.getElementById("gro-auth-password").value;

      if (!email || !password) {
        showMessage("Informe seu e-mail e sua senha.");
        return;
      }

      if (!supabaseClient) {
        showMessage("Conexão com o Supabase indisponível.");
        return;
      }

      setLoading(true);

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
          console.warn("Falha de autenticação:", error.message);
          return;
        }

        const authorized = await validateSession(data.session);

        if (!authorized) {
          await supabaseClient.auth.signOut();
        }

      } catch (error) {
        console.error("Erro no login:", error);
        showMessage("Erro de conexão. Tente novamente.");

      } finally {
        setLoading(false);
      }
    });

    document.getElementById("gro-forgot-password")
      .addEventListener("click", showForgotPassword);

    if (text) showMessage(text);
  }

  /* =======================================================
     SOLICITAR RECUPERAÇÃO DE SENHA
     ======================================================= */

  function showForgotPassword() {
    renderBox(`
      <h2>Recuperar senha</h2>

      <p class="gro-auth-subtitle">
        Informe o e-mail cadastrado no GRO Monitor Territorial MT.
        Enviaremos um link para criar uma nova senha.
      </p>

      <form id="gro-recovery-form">
        <label for="gro-recovery-email">E-mail cadastrado</label>
        <input
          id="gro-recovery-email"
          type="email"
          autocomplete="email"
          placeholder="Digite seu e-mail"
          required
        >

        <button id="gro-auth-submit" type="submit">
          ENVIAR LINK DE RECUPERAÇÃO
        </button>

        <button id="gro-back-login" class="gro-auth-link" type="button">
          Voltar ao login
        </button>

        <div id="gro-auth-message" role="alert"></div>
      </form>
    `);

    const button = document.getElementById("gro-auth-submit");
    button.dataset.normalText = "ENVIAR LINK DE RECUPERAÇÃO";

    document.getElementById("gro-back-login")
      .addEventListener("click", () => showLogin());

    document.getElementById("gro-recovery-form")
      .addEventListener("submit", async (event) => {
        event.preventDefault();

        const email =
          document.getElementById("gro-recovery-email").value.trim();

        if (!email) {
          showMessage("Informe seu e-mail.");
          return;
        }

        if (!supabaseClient || !navigator.onLine) {
          showMessage("É necessário estar conectado à internet.");
          return;
        }

        setLoading(true, "ENVIANDO...");

        try {
          const { error } =
            await supabaseClient.auth.resetPasswordForEmail(email, {
              redirectTo: APP_URL
            });

          if (error) {
            console.error("Erro ao solicitar recuperação:", error);
            showMessage(
              "Não foi possível enviar o link: " + error.message
            );
            return;
          }

          showMessage(
            "Se o endereço estiver cadastrado, você receberá um e-mail " +
            "com o link para redefinir sua senha. Verifique também o spam.",
            true
          );

        } catch (error) {
          console.error(error);
          showMessage(
            "Erro de conexão ao solicitar a recuperação. Tente novamente."
          );

        } finally {
          setLoading(false);
        }
      });
  }

  /* =======================================================
     TELA PARA CADASTRAR NOVA SENHA
     ======================================================= */

  function showResetPassword() {
    recoveryMode = true;
    window.groPasswordRecovery = true;

    renderBox(`
      <h2>Nova senha</h2>

      <p class="gro-auth-subtitle">
        Crie uma nova senha para acessar o GRO Monitor Territorial MT.
      </p>

      <form id="gro-reset-form">
        <label for="gro-new-password">Nova senha</label>
        <input
          id="gro-new-password"
          type="password"
          autocomplete="new-password"
          placeholder="Digite a nova senha"
          minlength="8"
          required
        >

        <label for="gro-confirm-password">Confirmar nova senha</label>
        <input
          id="gro-confirm-password"
          type="password"
          autocomplete="new-password"
          placeholder="Digite novamente a nova senha"
          minlength="8"
          required
        >

        <button id="gro-auth-submit" type="submit">
          SALVAR NOVA SENHA
        </button>

        <div id="gro-auth-message" role="alert"></div>
      </form>
    `);

    const button = document.getElementById("gro-auth-submit");
    button.dataset.normalText = "SALVAR NOVA SENHA";

    document.getElementById("gro-reset-form")
      .addEventListener("submit", async (event) => {
        event.preventDefault();

        const password =
          document.getElementById("gro-new-password").value;

        const confirmation =
          document.getElementById("gro-confirm-password").value;

        if (password.length < 8) {
          showMessage("A senha deve possuir pelo menos 8 caracteres.");
          return;
        }

        if (password !== confirmation) {
          showMessage("As senhas informadas não são iguais.");
          return;
        }

        if (!supabaseClient || !navigator.onLine) {
          showMessage("Conecte-se à internet para alterar sua senha.");
          return;
        }

        setLoading(true, "SALVANDO...");

        try {
          const { error } =
            await supabaseClient.auth.updateUser({
              password: password
            });

          if (error) {
            console.error("Erro ao atualizar senha:", error);
            showMessage(
              "Não foi possível atualizar a senha: " + error.message
            );
            return;
          }

          clearCachedProfile();

          await supabaseClient.auth.signOut();

          recoveryMode = false;
          window.groPasswordRecovery = false;

          showLogin(
            "Senha alterada com sucesso! Agora entre com sua nova senha."
          );

        } catch (error) {
          console.error("Erro na redefinição:", error);
          showMessage(
            "Ocorreu um erro ao salvar a senha. Tente novamente."
          );

        } finally {
          setLoading(false);
        }
      });
  }

  /* =======================================================
     PERFIL AUTORIZADO ARMAZENADO NO APARELHO
     ======================================================= */

  function readCachedProfile(userId) {
    try {
      const raw = localStorage.getItem(PROFILE_CACHE_KEY);

      if (!raw) return null;

      const cached = JSON.parse(raw);

      if (
        !cached ||
        !cached.profile ||
        cached.userId !== userId ||
        cached.profile.id !== userId ||
        cached.profile.ativo !== true ||
        !["administrador", "policial"].includes(
          cached.profile.perfil
        )
      ) {
        return null;
      }

      return cached.profile;

    } catch (error) {
      console.warn("Erro ao ler autorização offline:", error);
      return null;
    }
  }

  function saveCachedProfile(profile) {
    try {
      localStorage.setItem(
        PROFILE_CACHE_KEY,
        JSON.stringify({
          userId: profile.id,
          profile,
          savedAt: new Date().toISOString()
        })
      );
    } catch (error) {
      console.warn("Não foi possível armazenar o perfil offline:", error);
    }
  }

  function clearCachedProfile() {
    try {
      localStorage.removeItem(PROFILE_CACHE_KEY);
    } catch (error) {
      console.warn("Erro ao limpar perfil armazenado:", error);
    }
  }

  /* =======================================================
     IDENTIFICAR FALHA DE CONEXÃO
     ======================================================= */

  function isNetworkError(error) {
    if (!navigator.onLine) return true;

    if (!error) return false;

    const message = String(
      error.message || error.details || ""
    ).toLowerCase();

    return (
      error.name === "TypeError" ||
      message.includes("failed to fetch") ||
      message.includes("network request failed") ||
      message.includes("networkerror") ||
      message.includes("fetch failed") ||
      message.includes("connection")
    );
  }

  /* =======================================================
     BARRA DO USUÁRIO
     ======================================================= */

  function showUserBar(profile) {
    const oldBar = document.getElementById("gro-user-bar");
    if (oldBar) oldBar.remove();

    const bar = document.createElement("div");
    bar.id = "gro-user-bar";

    const info = document.createElement("span");
    info.id = "gro-user-info";

    const displayName = profile.nome || "Usuário";

    const displayRole =
      profile.perfil === "administrador"
        ? "ADMINISTRADOR"
        : "POLICIAL";

    info.textContent = displayName + " · " + displayRole;

    const logoutButton = document.createElement("button");
    logoutButton.id = "gro-logout";
    logoutButton.type = "button";
    logoutButton.textContent = "SAIR";

    logoutButton.addEventListener("click", async () => {
      logoutButton.disabled = true;
      logoutButton.textContent = "SAINDO...";

      if (!supabaseClient) {
        window.location.reload();
        return;
      }

      try {
        const { error } = await supabaseClient.auth.signOut();

        if (error) {
          logoutButton.disabled = false;
          logoutButton.textContent = "SAIR";
          alert("Não foi possível encerrar a sessão: " + error.message);
          return;
        }

        clearCachedProfile();
        window.location.reload();

      } catch (error) {
        logoutButton.disabled = false;
        logoutButton.textContent = "SAIR";
        alert("Não foi possível encerrar a sessão. Verifique a conexão.");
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
    window.groCurrentProfile = profile;
    window.groOfflineAuth = offline;
    window.groAccessRevoked = false;

    appLiberado = true;

    overlay.remove();
    showUserBar(profile);

    if (!offline) saveCachedProfile(profile);

    if (!window.groAuthAlreadyReleased) {
      window.groAuthAlreadyReleased = true;
      liberarAplicativo(true);
    }

    window.dispatchEvent(
      new CustomEvent("gro-auth-authorized", {
        detail: { offline, profile }
      })
    );

    console.info(
      offline
        ? "Acesso offline autorizado com perfil previamente validado."
        : "Acesso online autorizado:",
      profile.perfil
    );
  }

  /* =======================================================
     BLOQUEAR APLICATIVO
     ======================================================= */

  function blockApplication(reason, clearCache = false) {
    window.groAccessRevoked = true;
    window.groOfflineAuth = false;
    window.groCurrentProfile = null;

    if (clearCache) clearCachedProfile();

    const bar = document.getElementById("gro-user-bar");
    if (bar) bar.remove();

    showLogin(reason);

    window.dispatchEvent(
      new CustomEvent("gro-auth-revoked", {
        detail: { reason }
      })
    );
  }

  /* =======================================================
     VALIDAR PERFIL NO SUPABASE
     ======================================================= */

  async function validateSession(session) {
    if (!session || !session.user) return false;

    const userId = session.user.id;

    if (!supabaseClient) {
      const cached = readCachedProfile(userId);

      if (cached) {
        authorizeApplication(cached, true);
        return true;
      }

      showMessage(
        "Conexão com o Supabase não encontrada. " +
        "Conecte-se à internet para realizar o primeiro acesso."
      );

      return false;
    }

    try {
      const { data: profile, error } =
        await supabaseClient
          .from("perfis_usuarios")
          .select("id,nome,perfil,ativo")
          .eq("id", userId)
          .maybeSingle();

      if (error) {
        if (isNetworkError(error)) {
          const cached = readCachedProfile(userId);

          if (cached) {
            authorizeApplication(cached, true);
            return true;
          }

          showMessage(
            "Sem conexão e sem autorização anterior armazenada. " +
            "Conecte-se à internet para realizar o primeiro acesso."
          );

          return false;
        }

        console.error("Erro ao consultar perfil:", error);

        blockApplication(
          "Não foi possível validar sua autorização. " +
          "Tente novamente ou procure o administrador."
        );

        return false;
      }

      if (!profile) {
        clearCachedProfile();
        blockApplication(
          "Usuário sem cadastro de perfil autorizado. Procure o administrador.",
          true
        );
        return false;
      }

      if (profile.ativo !== true) {
        clearCachedProfile();
        blockApplication(
          "Seu acesso está desativado. Procure o administrador.",
          true
        );
        return false;
      }

      if (
        profile.perfil !== "administrador" &&
        profile.perfil !== "policial"
      ) {
        clearCachedProfile();
        blockApplication(
          "Seu perfil não possui autorização para acessar o sistema.",
          true
        );
        return false;
      }

      authorizeApplication(profile, false);
      return true;

    } catch (error) {
      console.error("Erro na validação:", error);

      if (isNetworkError(error)) {
        const cached = readCachedProfile(userId);

        if (cached) {
          authorizeApplication(cached, true);
          return true;
        }
      }

      showMessage(
        "Não foi possível verificar sua autorização. " +
        "Verifique a conexão e tente novamente."
      );

      return false;
    }
  }

  /* =======================================================
     REVALIDAR QUANDO A INTERNET VOLTAR
     ======================================================= */

  window.groRevalidateAccess = async function () {
    if (revalidando || !navigator.onLine || !supabaseClient) return;

    if (recoveryMode) return;

    revalidando = true;

    try {
      const { data, error } =
        await supabaseClient.auth.getSession();

      if (error) {
        console.warn("Não foi possível consultar a sessão:", error);
        return;
      }

      if (!data.session) {
        blockApplication(
          "Sua sessão não está mais válida. Faça login novamente."
        );
        return;
      }

      const authorized = await validateSession(data.session);

      if (authorized) {
        console.info("Acesso revalidado no Supabase.");
      }

    } catch (error) {
      console.warn("Falha ao revalidar acesso:", error);

    } finally {
      revalidando = false;
    }
  };

  window.addEventListener("online", () => {
    setTimeout(() => {
      window.groRevalidateAccess();
    }, 1500);
  });

  /* =======================================================
     INICIALIZAÇÃO DA AUTENTICAÇÃO
     ======================================================= */

  async function startAuthentication() {
    if (recoveryMode) {
      showResetPassword();
      return;
    }

    if (!supabaseClient) {
      showMessage(
        "Não foi possível carregar o Supabase. " +
        "Verifique a conexão para validar sua sessão."
      );
      return;
    }

    try {
      const { data, error } =
        await supabaseClient.auth.getSession();

      if (recoveryMode) {
        showResetPassword();
        return;
      }

      if (error) {
        console.warn("Erro ao consultar sessão:", error);
        showMessage(
          "Não foi possível consultar sua sessão. Verifique a conexão."
        );
        return;
      }

      if (data.session) {
        await validateSession(data.session);
      } else {
        showLogin("Informe seu e-mail e sua senha para entrar.");
      }

    } catch (error) {
      console.error("Erro na autenticação:", error);
      showMessage(
        "Não foi possível verificar sua sessão. Verifique a conexão."
      );
    }
  }

  /* =======================================================
     OBSERVAR EVENTOS DO SUPABASE
     ======================================================= */

  if (supabaseClient) {
    supabaseClient.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        recoveryMode = true;
        window.groPasswordRecovery = true;
        showResetPassword();
        return;
      }

      if (event === "SIGNED_OUT" && appLiberado) {
        clearCachedProfile();

        blockApplication(
          "Sua sessão foi encerrada. Faça login novamente.",
          true
        );
      }
    });
  }

  /* =======================================================
     INICIAR
     ======================================================= */

  if (recoveryMode) {
    showResetPassword();
  } else {
    showLogin();
    startAuthentication();
  }

})();
