
"use strict";

(() => {
  const FUNCTION_NAME = "gro-admin";

  function iniciarPainel() {
    const perfil = window.groCurrentProfile;

    if (!perfil || perfil.perfil !== "administrador") return;
    if (document.getElementById("groAdminButton")) return;

    const button = document.createElement("button");
    button.id = "groAdminButton";
    button.type = "button";
    button.textContent = "ADMINISTRAÇÃO";
    button.style.cssText = `
      position:fixed;
      right:15px;
      bottom:15px;
      z-index:9998;
      padding:13px 18px;
      border:0;
      border-radius:10px;
      background:#123b60;
      color:white;
      font-weight:bold;
      cursor:pointer;
      box-shadow:0 3px 12px #0004;
    `;

    document.body.appendChild(button);

    const painel = document.createElement("div");
    painel.id = "groAdminPanel";
    painel.style.cssText = `
      display:none;
      position:fixed;
      inset:0;
      z-index:9999;
      background:#0009;
      padding:15px;
      overflow:auto;
    `;

    painel.innerHTML = `
      <div style="
        max-width:750px;
        margin:30px auto;
        padding:20px;
        background:white;
        border-radius:12px;
        color:#222;
      ">
        <div style="
          display:flex;
          justify-content:space-between;
          align-items:center;
          gap:10px;
        ">
          <h2 style="margin:0">ADMINISTRAÇÃO DE USUÁRIOS</h2>
          <button id="groAdminClose" type="button">FECHAR</button>
        </div>

        <p>Consulta dos usuários cadastrados no sistema.</p>

        <button id="groAdminRefresh" type="button">
          CONSULTAR USUÁRIOS
        </button>

        <p id="groAdminMessage" role="status"></p>
        <div id="groAdminUsers"></div>
      </div>
    `;

    document.body.appendChild(painel);

    button.addEventListener("click", () => {
      painel.style.display = "block";
    });

    painel.querySelector("#groAdminClose").addEventListener("click", () => {
      painel.style.display = "none";
    });

    painel.querySelector("#groAdminRefresh").addEventListener(
      "click",
      consultarUsuarios
    );

    async function consultarUsuarios() {
      const mensagem = painel.querySelector("#groAdminMessage");
      const lista = painel.querySelector("#groAdminUsers");
      const atualizar = painel.querySelector("#groAdminRefresh");

      mensagem.textContent = "Consultando usuários...";
      lista.innerHTML = "";
      atualizar.disabled = true;

      try {
        const supabase = window.supabaseClient;

        if (!supabase) {
          throw new Error("Conexão com o Supabase não encontrada.");
        }

        const { data, error } = await supabase.functions.invoke(
          FUNCTION_NAME,
          {
            body: { action: "list" }
          }
        );

        if (error) {
          throw error;
        }

        if (!data || data.success !== true) {
          throw new Error(data?.error || "Não foi possível consultar os usuários.");
        }

        const usuarios = data.users || [];

        mensagem.textContent =
          `Consulta concluída. Total de usuários: ${usuarios.length}.`;

        if (usuarios.length === 0) {
          lista.textContent = "Nenhum usuário encontrado.";
          return;
        }

        usuarios.forEach((usuario) => {
          const item = document.createElement("div");

          item.style.cssText = `
            border:1px solid #ddd;
            border-radius:8px;
            padding:12px;
            margin-top:10px;
          `;

          const nome = document.createElement("strong");
          nome.textContent = usuario.nome || "Sem nome";

          const detalhes = document.createElement("p");
          detalhes.style.margin = "6px 0 0";
          detalhes.textContent =
            `E-mail: ${usuario.email || "Não informado"} | ` +
            `Perfil: ${usuario.perfil} | ` +
            `Acesso: ${usuario.ativo ? "ATIVO" : "BLOQUEADO"}`;

          item.append(nome, detalhes);

          if (usuario.administrador_principal) {
            const principal = document.createElement("p");
            principal.textContent = "ADMINISTRADOR PRINCIPAL";
            principal.style.cssText =
              "color:#176b36;font-weight:bold;margin:6px 0 0;";
            item.appendChild(principal);
          }

          lista.appendChild(item);
        });

      } catch (erro) {
        console.error("Erro no painel administrativo:", erro);
        mensagem.textContent =
          erro.message || "Erro ao consultar os usuários.";
      } finally {
        atualizar.disabled = false;
      }
    }
  }

  function verificarAutorizacao() {
    iniciarPainel();
  }

  document.addEventListener(
    "gro-auth-authorized",
    verificarAutorizacao
  );

  if (window.groCurrentProfile) {
    iniciarPainel();
  }
})();
