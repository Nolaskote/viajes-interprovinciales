// js/features/panico.js - Lógica del botón de pánico (ubicación GPS)
(function () {
  'use strict';

  const PANIC_ENDPOINT = (window.PANIC_CONFIG && window.PANIC_CONFIG.endpoint) || '/PANICO/panico_api.php';

  let panicActive = false;
  let panicWatchId = null;
  let panicButtonRef = null;
  let panicLastCoords = null;
  let panicNoteInterval = null;
  let _lastSentNote = '';

  function showPanicToast(message) {
    try {
      let toast = document.getElementById('panic-toast');
      if (!toast) {
        toast = document.createElement('div');
        toast.id = 'panic-toast';
        toast.className = 'panic-toast';
        document.body.appendChild(toast);
      }
      toast.textContent = message;
      toast.style.opacity = '1';
      toast.style.pointerEvents = 'auto';
      clearTimeout(showPanicToast._timer);
      showPanicToast._timer = setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.pointerEvents = 'none';
      }, 3500);
    } catch (e) { }
  }

  function logNoteSent(note) {
    const log = document.getElementById('panic-note-log');
    if (!log) return;
    const now = new Date();
    const hm = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0') + ':' + now.getSeconds().toString().padStart(2, '0');
    const entry = document.createElement('div');
    entry.className = 'panic-log-entry';
    entry.textContent = hm + ' — ' + note;
    log.insertBefore(entry, log.firstChild);
    while (log.children.length > 5) log.removeChild(log.lastChild);
  }

  function sendPanicLocation(coords) {
    if (!PANIC_ENDPOINT) {
      showPanicToast('Servicio de ayuda no está configurado todavía.');
      return Promise.resolve();
    }

    panicLastCoords = coords || panicLastCoords;

    const appData = window.appData || {};
    const noteEl = document.getElementById('panic-note');
    let note = noteEl && noteEl.value ? String(noteEl.value) : '';
    if (note.length > 500) {
      note = note.slice(0, 500);
    }
    const payload = {
      lat: coords.latitude,
      lng: coords.longitude,
      accuracy: coords.accuracy,
      timestamp: Date.now(),
      provinceId: appData.currentProvince && appData.currentProvince.id || null,
      terminalId: appData.currentTerminal && appData.currentTerminal.id || null,
      terminalName: appData.currentTerminal && appData.currentTerminal.nombre || null,
      userAgent: navigator.userAgent,
      href: window.location.href,
      note: note
    };

    return fetch(PANIC_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(async (response) => {
      let result = null;
      try {
        result = await response.json();
      } catch (e) {
        result = null;
      }

      if (!response.ok || (result && result.ok === false)) {
        const error = new Error(result && result.error ? result.error : 'No se pudo enviar la ubicación.');
        error.status = response.status;
        throw error;
      }

      return result || { ok: true };
    });
  }

  function autoSendNote() {
    if (!panicActive || !panicLastCoords) return;
    const noteEl = document.getElementById('panic-note');
    const note = noteEl ? noteEl.value.trim() : '';
    if (!note || note === _lastSentNote) return;
    _lastSentNote = note;
    sendPanicLocation(panicLastCoords)
      .then(() => {
        logNoteSent(note);
        showPanicToast('Nota registrada automáticamente.');
      })
      .catch(() => {
        _lastSentNote = '';
      });
  }

  function ensurePanicModal() {
    let backdrop = document.getElementById('panic-modal-backdrop');
    if (backdrop) return backdrop;

    backdrop = document.createElement('div');
    backdrop.id = 'panic-modal-backdrop';
    backdrop.className = 'panic-modal-backdrop';
    backdrop.innerHTML = `
      <div class="panic-modal">
        <h2>Modo pánico activado</h2>
        <p>El sistema de pánico está enviando tu ubicación mientras esta pantalla esté abierta.\nSi no estás en una emergencia, pulsa "Cancelar emergencia".</p>
        <div class="panic-demo-notice">
          <strong>Importante:</strong> Esta herramienta no reemplaza una llamada a los servicios de emergencia oficiales. Si tu vida o tu integridad están en riesgo, llama primero al <strong>911 (ECU 911)</strong>. Busvas comparte tu ubicación con nuestro equipo para ayudarte a coordinar, pero no es un servicio policial ni médico.
        </div>
        <div class="panic-note-block">
          <label for="panic-note">Describe brevemente qué ocurre (opcional):</label>
          <textarea id="panic-note" class="panic-note" rows="2" maxlength="300" placeholder="Ej: Bus interprovincial, salida de Riobamba hacia Quito, sospecha de robo..."></textarea>
          <div id="panic-note-log" class="panic-note-log"></div>
        </div>
        <div class="panic-modal-actions">
          <button type="button" id="panic-send-note-btn" class="panic-send-btn">Enviar comentario</button>
          <button type="button" id="panic-cancel-btn" class="panic-cancel-btn">Cancelar emergencia</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const noteEl = backdrop.querySelector('#panic-note');
    if (noteEl) {
      noteEl.addEventListener('input', () => {
        try { localStorage.setItem('busvas_panic_note', noteEl.value); } catch (e) { }
        _lastSentNote = '';
      });
    }

    const cancelBtn = document.getElementById('panic-cancel-btn');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        stopPanicMode();
      });
    }

    const sendNoteBtn = document.getElementById('panic-send-note-btn');
    if (sendNoteBtn) {
      sendNoteBtn.addEventListener('click', () => {
        sendPanicNoteOnly();
      });
    }

    return backdrop;
  }

  function openPanicModal() {
    const backdrop = ensurePanicModal();
    backdrop.style.display = 'flex';

    const noteEl = document.getElementById('panic-note');
    if (noteEl && !noteEl.value) {
      try {
        const saved = localStorage.getItem('busvas_panic_note');
        if (saved) {
          noteEl.value = saved;
          _lastSentNote = '';
        }
      } catch (e) { }
    }
  }

  function closePanicModal() {
    const backdrop = document.getElementById('panic-modal-backdrop');
    if (backdrop) {
      backdrop.style.display = 'none';
    }
  }

  function stopPanicMode() {
    panicActive = false;
    clearInterval(panicNoteInterval);
    panicNoteInterval = null;
    _lastSentNote = '';

    if (panicWatchId !== null && navigator.geolocation && navigator.geolocation.clearWatch) {
      navigator.geolocation.clearWatch(panicWatchId);
    }
    panicWatchId = null;

    closePanicModal();

    try { localStorage.removeItem('busvas_panic_note'); } catch (e) { }

    const noteEl = document.getElementById('panic-note');
    if (noteEl) noteEl.value = '';
    const log = document.getElementById('panic-note-log');
    if (log) log.innerHTML = '';

    if (panicButtonRef) {
      panicButtonRef._panicBusy = false;
      panicButtonRef.classList.remove('panic-button--sending', 'panic-button--success', 'panic-button--error');
    }

    showPanicToast('Emergencia cancelada.');
  }

  function sendPanicNoteOnly() {
    if (!panicActive) {
      showPanicToast('Activa primero el modo pánico.');
      return;
    }

    if (!panicLastCoords) {
      showPanicToast('Aún no tenemos tu ubicación. Espera unos segundos.');
      return;
    }

    const noteEl = document.getElementById('panic-note');
    const note = noteEl ? noteEl.value.trim() : '';

    sendPanicLocation(panicLastCoords)
      .then(() => {
        if (note) {
          logNoteSent(note);
          _lastSentNote = note;
        }
        showPanicToast('Comentario enviado. Seguimos atentos.');
      })
      .catch((error) => {
        showPanicToast(error && error.message ? error.message : 'No se pudo enviar el comentario. Intenta nuevamente.');
      });
  }

  function startPanicMode(btn) {
    if (!navigator.geolocation) {
      showPanicToast('Tu dispositivo no permite ubicación.');
      return;
    }

    if (panicActive) {
      openPanicModal();
      return;
    }

    panicActive = true;
    panicButtonRef = btn;

    if (!panicButtonRef) {
      panicButtonRef = document.getElementById('panic-button');
    }
    if (!panicButtonRef) return;

    panicButtonRef._panicBusy = true;
    panicButtonRef.classList.remove('panic-button--success', 'panic-button--error');
    panicButtonRef.classList.add('panic-button--sending');

    clearInterval(panicNoteInterval);
    _lastSentNote = '';
    panicNoteInterval = setInterval(autoSendNote, 5000);

    openPanicModal();
    showPanicToast('Modo pánico activado. Intentando obtener tu ubicación...');

    const geoOptions = {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 10000
    };

    const handleInitialGeoError = (err) => {
      if (!panicActive) return;
      panicButtonRef.classList.remove('panic-button--sending');
      panicButtonRef.classList.add('panic-button--error');
      if (err && err.code === 1) {
        showPanicToast('Permiso de ubicación denegado. Actívalo en tu navegador.');
      } else {
        showPanicToast('No se pudo obtener la ubicación. Intenta de nuevo.');
      }
    };

    const handleWatchError = (err) => {
      if (!panicActive) return;
      if (err && err.code === 1) {
        showPanicToast('Se perdió el permiso de ubicación. Revisa los ajustes de tu navegador.');
      } else {
        showPanicToast('Se perdió temporalmente la señal de ubicación. Seguimos intentando.');
      }
    };

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!panicActive) return;
        const noteEl = document.getElementById('panic-note');
        const hasNote = noteEl && noteEl.value.trim();
        sendPanicLocation(pos.coords).then(() => {
          panicButtonRef.classList.remove('panic-button--sending');
          panicButtonRef.classList.add('panic-button--success');
          if (hasNote) {
            showPanicToast('Ubicación y nota enviadas. Mantén esta pantalla abierta.');
          } else {
            showPanicToast('Ubicación enviada. Mantén esta pantalla abierta.');
          }
        }).catch((error) => {
          panicButtonRef.classList.remove('panic-button--sending');
          panicButtonRef.classList.add('panic-button--error');
          showPanicToast(error && error.message ? error.message : 'No se pudo enviar la ubicación. Intenta nuevamente.');
        });

        if (navigator.geolocation && navigator.geolocation.watchPosition) {
          panicWatchId = navigator.geolocation.watchPosition(
            (nextPos) => {
              if (!panicActive) return;
              sendPanicLocation(nextPos.coords).catch(() => { });
            },
            handleWatchError,
            geoOptions
          );
        }
      },
      handleInitialGeoError,
      geoOptions
    );
  }

  function handlePanicButtonClick(btn) {
    if (!btn) {
      btn = document.getElementById('panic-button');
    }
    startPanicMode(btn);
  }

  function wirePanicButton() {
    const btn = document.getElementById('panic-button');
    if (!btn) return;
    if (btn._panicWired) return;
    btn._panicWired = true;
    btn.addEventListener('click', () => handlePanicButtonClick(btn));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wirePanicButton);
  } else {
    wirePanicButton();
  }

  window.PANICO = window.PANICO || {
    sendPanicLocation,
    handlePanicButtonClick,
    showPanicToast
  };
})();
