/* ============================================================
   Sistema de pedidos por WhatsApp
   ============================================================ */
(() => {

  /* ---------- CONFIGURACIÓN: cambiá estos datos ---------- */
  const CONFIG = {
    // Número del local con código de país, sin +, espacios ni guiones.
    // Argentina (celular): 549 + código de área sin 0 + número sin 15.
    // Ejemplo: 5491122334455
    telefono: "5492233010290",
    negocio: "La Burga",
    sucursales: ["Centro", "Costa", "Norte"],
    costoEnvio: 0,                       // 0 = sin cargo; ej: 1500
    pagos: ["Efectivo", "Transferencia", "Tarjeta / Mercado Pago"],
  };
  /* -------------------------------------------------------- */

  const KEY = "pedido-carrito";
  const $ = (s, r = document) => r.querySelector(s);
  const peso = (n) => "$" + Math.round(n).toLocaleString("es-AR");

  /* ---------- Estado ---------- */
  let carrito = cargar();

  function cargar() {
    try {
      const datos = JSON.parse(localStorage.getItem(KEY)) || {};
      const limpio = {};
      for (const [id, it] of Object.entries(datos)) {
        const cant = Math.floor(Number(it.cant));
        const precio = Number(it.precio);
        if (
        it &&
        typeof it.nombre === "string" &&
        it.nombre.length > 0 &&
        Number.isSafeInteger(cant) &&
        cant > 0 &&
        Number.isFinite(precio) &&
        precio >= 0
) {
        }
      }
      return limpio;
    } catch {
      return {};
    }
  }

  function guardar() {
    try { localStorage.setItem(KEY, JSON.stringify(carrito)); } catch { /* sin almacenamiento */ }
  }

  const items = () => Object.values(carrito);
  const cantidadTotal = () => items().reduce((s, i) => s + i.cant, 0);
  const subtotal = () => items().reduce((s, i) => s + i.cant * i.precio, 0);

  /* ---------- Interfaz (se inyecta sola) ---------- */
  const opciones = (lista) => lista.map((o) => `<option>${o}</option>`).join("");

  document.body.insertAdjacentHTML("beforeend", `
    <button type="button" id="carrito-fab" aria-label="Ver mi pedido">
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6h15l-1.5 9h-12z"/><path d="M6 6 5 3H2"/><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/></svg>
      <span id="carrito-cuenta" aria-hidden="true">0</span>
    </button>

    <div id="carrito-overlay" hidden></div>

    <aside id="carrito" role="dialog" aria-modal="true" aria-labelledby="carrito-titulo" aria-hidden="true">
      <header class="carrito-cab">
        <h2 id="carrito-titulo">Tu pedido</h2>
        <button type="button" id="carrito-cerrar" aria-label="Cerrar">&times;</button>
      </header>

      <div class="carrito-cuerpo">
        <p id="carrito-vacio">Todavía no agregaste nada. ¡Elegí una hamburguesa del menú!</p>
        <ul id="carrito-lista"></ul>

        <form id="carrito-form" novalidate>
          <label>Tu nombre
            <input type="text" id="p-nombre" autocomplete="name" maxlength="60" required>
          </label>

          <fieldset>
            <legend>¿Cómo lo querés?</legend>
            <label class="radio"><input type="radio" name="entrega" value="retiro" checked> Retiro en el local</label>
            <label class="radio"><input type="radio" name="entrega" value="envio"> Envío a domicilio</label>
          </fieldset>

          <label id="p-sucursal-wrap">Sucursal
            <select id="p-sucursal">${opciones(CONFIG.sucursales)}</select>
          </label>

          <label id="p-direccion-wrap" hidden>Dirección de entrega
            <input type="text" id="p-direccion" autocomplete="street-address" maxlength="120" placeholder="Calle, número, piso/depto">
          </label>

          <label>Forma de pago
            <select id="p-pago">${opciones(CONFIG.pagos)}</select>
          </label>

          <label>Aclaraciones (opcional)
            <textarea id="p-notas" rows="2" maxlength="300" placeholder="Sin cebolla, punto de la carne, timbre…"></textarea>
          </label>

          <dl class="totales">
            <div><dt>Subtotal</dt><dd id="t-sub"></dd></div>
            <div id="t-envio-fila" hidden><dt>Envío</dt><dd id="t-envio"></dd></div>
            <div class="total"><dt>Total</dt><dd id="t-total"></dd></div>
          </dl>

          <p id="carrito-error" role="alert" hidden></p>

          <button type="submit" id="carrito-enviar" class="boton">Enviar pedido por WhatsApp</button>
          <button type="button" id="carrito-vaciar" class="link-btn">Vaciar pedido</button>
        </form>
      </div>
    </aside>
  `);

  const el = {
    fab: $("#carrito-fab"), cuenta: $("#carrito-cuenta"),
    overlay: $("#carrito-overlay"), panel: $("#carrito"),
    cerrar: $("#carrito-cerrar"), vacio: $("#carrito-vacio"),
    lista: $("#carrito-lista"), form: $("#carrito-form"),
    nombre: $("#p-nombre"), sucWrap: $("#p-sucursal-wrap"), suc: $("#p-sucursal"),
    dirWrap: $("#p-direccion-wrap"), dir: $("#p-direccion"),
    pago: $("#p-pago"), notas: $("#p-notas"),
    sub: $("#t-sub"), envioFila: $("#t-envio-fila"), envio: $("#t-envio"), total: $("#t-total"),
    error: $("#carrito-error"), vaciar: $("#carrito-vaciar"),
  };

  const esEnvio = () => $('input[name="entrega"]:checked').value === "envio";
  const costoEnvio = () => (esEnvio() ? CONFIG.costoEnvio : 0);

  /* ---------- Render ---------- */
  function render() {
    const n = cantidadTotal();
    el.cuenta.textContent = n;
    el.fab.classList.toggle("tiene-items", n > 0);

    el.lista.replaceChildren();
    for (const [id, it] of Object.entries(carrito)) {
      const li = document.createElement("li");

      const info = document.createElement("div");
      info.className = "it-info";
      const nom = document.createElement("strong");
      nom.textContent = it.nombre;
      const pr = document.createElement("span");
      pr.textContent = peso(it.precio * it.cant);
      info.append(nom, pr);

      const cant = document.createElement("div");
      cant.className = "it-cant";
      const menos = botonCant("−", `Quitar una ${it.nombre}`, id, -1);
      const num = document.createElement("span");
      num.textContent = it.cant;
      const mas = botonCant("+", `Agregar una ${it.nombre}`, id, 1);
      cant.append(menos, num, mas);

      li.append(info, cant);
      el.lista.append(li);
    }

    const hay = n > 0;
    el.vacio.hidden = hay;
    el.lista.hidden = !hay;
    el.form.hidden = !hay;

    const sub = subtotal();
    const env = costoEnvio();
    el.sub.textContent = peso(sub);
    el.envioFila.hidden = !esEnvio();
    el.envio.textContent = env > 0 ? peso(env) : "Sin cargo";
    el.total.textContent = peso(sub + env);
  }

  function botonCant(texto, etiqueta, id, delta) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = texto;
    b.setAttribute("aria-label", etiqueta);
    b.dataset.id = id;
    b.dataset.delta = delta;
    return b;
  }

  /* ---------- Acciones ---------- */
  function agregar(id, nombre, precio) {
    if (carrito[id]) carrito[id].cant = Math.min(carrito[id].cant + 1, 99);
    else carrito[id] = { nombre, precio, cant: 1 };
    guardar();
    render();
  }

  function cambiar(id, delta) {
    if (!carrito[id]) return;
    carrito[id].cant += delta;
    if (carrito[id].cant <= 0) delete carrito[id];
    else carrito[id].cant = Math.min(carrito[id].cant, 99);
    guardar();
    render();
  }

  let ultimoFoco = null;

  function abrir() {
    ultimoFoco = document.activeElement;
    el.overlay.hidden = false;
    el.panel.classList.add("abierto");
    el.panel.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    el.cerrar.focus();
  }

  function cerrar() {
    el.overlay.hidden = true;
    el.panel.classList.remove("abierto");
    el.panel.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (ultimoFoco && ultimoFoco.focus) ultimoFoco.focus();
  }

  function mostrarError(msg) {
    el.error.textContent = msg;
    el.error.hidden = !msg;
  }

  /* ---------- Mensaje de WhatsApp ---------- */
  function armarMensaje() {
    const env = costoEnvio();
    const sub = subtotal();
    const lineas = [];

    lineas.push(`*Nuevo pedido - ${CONFIG.negocio}*`);
    lineas.push("");
    lineas.push(`*Cliente:* ${el.nombre.value.trim()}`);
    if (esEnvio()) {
      lineas.push("*Entrega:* Envío a domicilio");
      lineas.push(`*Dirección:* ${el.dir.value.trim()}`);
    } else {
      lineas.push(`*Entrega:* Retiro en sucursal ${el.suc.value}`);
    }
    lineas.push(`*Pago:* ${el.pago.value}`);
    lineas.push("");
    lineas.push("*Pedido:*");
    for (const it of items()) {
      lineas.push(`• ${it.cant} x ${it.nombre} - ${peso(it.cant * it.precio)}`);
    }
    lineas.push("");
    lineas.push(`Subtotal: ${peso(sub)}`);
    if (esEnvio()) lineas.push(`Envío: ${env > 0 ? peso(env) : "Sin cargo"}`);
    lineas.push(`*TOTAL: ${peso(sub + env)}*`);

    const notas = el.notas.value.trim();
    if (notas) {
      lineas.push("");
      lineas.push(`*Aclaraciones:* ${notas}`);
    }
    return lineas.join("\n");
  }

  function enviar(e) {
    e.preventDefault();
    mostrarError("");

    if (cantidadTotal() === 0) return mostrarError("Tu pedido está vacío.");
    if (!el.nombre.value.trim()) { el.nombre.focus(); return mostrarError("Escribí tu nombre."); }
    if (esEnvio() && !el.dir.value.trim()) { el.dir.focus(); return mostrarError("Escribí la dirección de entrega."); }

    if (!/^\d{10,15}$/.test(CONFIG.telefono)) {
      return mostrarError("Falta configurar el número de WhatsApp del local en pedido.js.");
    }

    const url = `https://wa.me/${CONFIG.telefono}?text=${encodeURIComponent(armarMensaje())}`;
    const ventana = window.open(url, "_blank", "noopener");
    if (!ventana) window.location.href = url;
  }

  /* ---------- Eventos ---------- */
  // Botones "Pedir ahora" de las tarjetas: <button class="pedido" data-nombre="..." data-precio="...">
  document.addEventListener("click", (e) => {
    const add = e.target.closest(".pedido[data-nombre]");
    if (add) {
      const nombre = add.dataset.nombre;
      const precio = Number(add.dataset.precio);
      if (!nombre || !(precio >= 0)) return;
      agregar(add.dataset.id || nombre.toLowerCase().replace(/\s+/g, "-"), nombre, precio);
      const original = add.dataset.texto || add.textContent;
      add.dataset.texto = original;
      add.textContent = "¡Agregada!";
      add.disabled = true;
      setTimeout(() => { add.textContent = original; add.disabled = false; }, 1000);
      return;
    }

    // Cualquier enlace con data-abrir-carrito (menú "Pedir Online", botón del hero…)
    const abrirLink = e.target.closest("[data-abrir-carrito]");
    if (abrirLink) {
      e.preventDefault();
      if (cantidadTotal() > 0) abrir();
      else {
        const menu = $("#menu");
        if (menu) menu.scrollIntoView({ behavior: "smooth" });
      }
    }
  });

  el.fab.addEventListener("click", abrir);
  el.cerrar.addEventListener("click", cerrar);
  el.overlay.addEventListener("click", cerrar);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && el.panel.classList.contains("abierto")) cerrar();
  });

  el.lista.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-id]");
    if (b) cambiar(b.dataset.id, Number(b.dataset.delta));
  });

  el.form.addEventListener("change", (e) => {
    if (e.target.name === "entrega") {
      const envio = esEnvio();
      el.dirWrap.hidden = !envio;
      el.sucWrap.hidden = envio;
      mostrarError("");
      render();
    }
  });

  el.form.addEventListener("submit", enviar);

  el.vaciar.addEventListener("click", () => {
    carrito = {};
    guardar();
    render();
    cerrar();
  });

  // Muestra el precio al lado de cada botón "Pedir ahora"
  document.querySelectorAll(".pedido[data-precio]").forEach((b) => {
    const precio = Number(b.dataset.precio);
    if (!(precio >= 0)) return;
    const tag = document.createElement("p");
    tag.className = "precio-tag";
    tag.textContent = peso(precio);
    b.before(tag);
  });

  render();
})();
