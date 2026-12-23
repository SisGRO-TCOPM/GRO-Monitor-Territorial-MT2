
"use strict";

(() => {
  const FUNCTION_NAME = "gro-admin";
  const MAIN_ADMIN_ID = "bdcd9933-3c5f-4792-be9e-68b4c4b3eb9f";

  function iniciarPainel() {
    const perfil = window.groCurrentProfile;

    if (!perfil || perfil.perfil !== "administrador") return;
    if (document.getElementById("groAdminButton")) return;

    const isMainAdmin = perfil.id === MAIN_ADMIN_ID;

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
        font-family:Arial,sans-serif;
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

        <div id="groAdminRegistration"></div>

        <hr style="margin:20px 0">

        <h3>Usuários cadastrados</h3>

        <button id="groAdminRefresh" type="button">
          CONSULTAR USUÁRIOS
        </button>

        <p id="groAdminMessage" role="status"></p>
        <div id="groAdminUsers"></div>
      </div>
    `;

    document.body.appendChild(painel);

    if (isMainAdmin) {
      painel.querySelector("#groAdminRegistration").innerHTML = `
        <h3>Cadastrar novo policial</h3>

        <form id="groAdminInviteForm">
          <label for="groAdminName">Nome completo</label>
          <input
            id="groAdminName"
            type="text"
            minlength="3"
            maxlength="120"
            required
            placeholder="Nome completo do policial"
            style="display:block;width:100%;box-sizing:border-box;padding:11px;margin:7px 0 12px;border:1px solid #ccc;border-radius:6px"
          >

          <label for="groAdminEmail">E-mail</label>
          <input
            id="groAdminEmail"
            type="email"
            maxlength="254"
            required
            placeholder="E-mail do policial"
            style="display:block;width:100%;box-sizing:border-box;padding:11px;margin:7px 0 12px;border:1px solid #ccc;border-radius:6px"
          >

          <button id="groAdminInviteButton" type="submit">
            CADASTRAR E ENVIAR CONVITE
          </button>
        </form>

        <p id="groAdminInviteMessage" role="status"></p>
      `;
    } else {
      painel.querySelector("#groAdminRegistration").textContent =
        "O cadastro de novos usuários é exclusivo do administrador principal.";
    }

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

    if (isMainAdmin) {
      painel.querySelector("#groAdminInviteForm").addEventListener(
        "submit",
        cadastrarPolicial
      );
    }

    async function chamarFuncao(body) {
      const supabase = window.supabaseClient;

      if (!supabase) {
        throw new Error("Conexão com o Supabase não encontrada.");
      }

      const { data, error } = await supabase.functions.invoke(
        FUNCTION_NAME,
        { body }
      );

      if (error) {
        let mensagem = error.message;

        try {
          if (error.context) {
            const resposta = await error.context.json();
            mensagem = resposta.error || mensagem;
          }
        } catch (_) {}

        throw new Error(mensagem);
      }

      if (!data || data.success !== true) {
        throw new Error(data?.error || "Não foi possível concluir a operação.");
      }

      return data;
    }

    async function cadastrarPolicial(event) {
      event.preventDefault();

      const nome = painel.querySelector("#groAdminName").value.trim();
      const email = painel.querySelector("#groAdminEmail").value.trim();

      const mensagem = painel.querySelector("#groAdminInviteMessage");
      const cadastrar = painel.querySelector("#groAdminInviteButton");

      if (nome.length < 3) {
        mensagem.textContent = "Informe o nome completo.";
        return;
      }

      if (!email) {
        mensagem.textContent = "Informe o e-mail.";
        return;
      }

      if (!confirm(
        "Confirma o cadastro de " + nome +
        " e o envio do convite para " + email + "?"
      )) {
        return;
      }

      cadastrar.disabled = true;
      cadastrar.textContent = "CADASTRANDO...";
      mensagem.textContent = "Criando cadastro e enviando convite...";

      try {
        const resultado = await chamarFuncao({
          action: "invite",
          nome,
          email
        });

        mensagem.textContent =
          resultado.message || "Convite enviado com sucesso!";

        painel.querySelector("#groAdminInviteForm").reset();

        await consultarUsuarios();

      } catch (erro) {
        console.error("Erro ao cadastrar policial:", erro);
        mensagem.textContent =
          erro.message || "Não foi possível cadastrar o policial.";

      } finally {
        cadastrar.disabled = false;
        cadastrar.textContent = "CADASTRAR E ENVIAR CONVITE";
      }
    }

    async function alterarAcesso(usuario, botao) {
      const novoEstado = !usuario.ativo;

      const acao = novoEstado ? "ATIVAR" : "BLOQUEAR";

      if (!confirm(
        "Confirma " + acao.toLowerCase() +
        " o acesso de " + (usuario.nome || usuario.email) + "?"
      )) {
        return;
      }

      botao.disabled = true;
      botao.textContent = "AGUARDE...";

      try {
        const resultado = await chamarFuncao({
          action: "set_active",
          targetId: usuario.id,
          ativo: novoEstado
        });

        painel.querySelector("#groAdminMessage").textContent =
          resultado.message || "Acesso atualizado com sucesso.";

        await consultarUsuarios();

      } catch (erro) {
        console.error("Erro ao alterar acesso:", erro);

        painel.querySelector("#groAdminMessage").textContent =
          erro.message || "Não foi possível alterar o acesso.";

        botao.disabled = false;
        botao.textContent = novoEstado ? "ATIVAR ACESSO" : "BLOQUEAR ACESSO";
      }
    }

    async function consultarUsuarios() {
      const mensagem = painel.querySelector("#groAdminMessage");
      const lista = painel.querySelector("#groAdminUsers");
      const atualizar = painel.querySelector("#groAdminRefresh");

      mensagem.textContent = "Consultando usuários...";
      lista.innerHTML = "";
      atualizar.disabled = true;

      try {
        const data = await chamarFuncao({ action: "list" });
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

          // Não permite alterar a própria conta.
          // A proteção da conta principal também é validada no servidor.
          if (
            usuario.id !== perfil.id &&
            !usuario.administrador_principal
          ) {
            const acao = document.createElement("button");
            acao.type = "button";
            acao.textContent = usuario.ativo
              ? "BLOQUEAR ACESSO"
              : "ATIVAR ACESSO";

            acao.style.cssText = `
              margin-top:10px;
              padding:9px 13px;
              border:0;
              border-radius:6px;
              background:${usuario.ativo ? "#a52626" : "#176b36"};
              color:white;
              font-weight:bold;
              cursor:pointer;
            `;

            acao.addEventListener("click", () => {
              alterarAcesso(usuario, acao);
            });

            item.appendChild(acao);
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

  window.addEventListener("gro-auth-authorized", iniciarPainel);

  if (window.groCurrentProfile) {
    iniciarPainel();
  }
})();
