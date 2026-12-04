// ========== SISTEMA DE MODIFICACIÓN/SUSTITUCIÓN DE DATOS ==========
// Algoritmo para sustituir nombres, imágenes y datos de cooperativas
// sin modificar los archivos originales (data.json, coop.json)

(function() {
    'use strict';

    // ========== CONFIGURACIÓN GLOBAL ==========
    const MODIF_CONFIG = {
        // Activar/desactivar sistema de sustitución
        ACTIVE: false,  // Cambiar a false para mostrar datos reales

        // Mantener presionado (ms) para revelar temporalmente nombre+logo reales
        HOLD_REVEAL_MS: 2000,

        // Tiempo extra visible después de soltar el dedo
        HOLD_REVEAL_STICKY_MS: 1000,

        // Permitir deslizamiento leve del dedo sin cancelar el gesto
        HOLD_MOVE_TOLERANCE_PX: 90,
        
        // Colores por defecto si no están definidos en coop.json
        DEFAULT_GRADIENT: {
            color1: '#2c4f9e',
            color2: '#1565c0'
        }
    };

    function ensureModifDynamicStyles() {
        const styleId = 'modif-dynamic-effects';
        if (document.getElementById(styleId)) return;
        const style = document.createElement('style');
        style.id = styleId;
        style.textContent = `
            @keyframes modifQuickShake {
                0% { transform: translateX(0); }
                25% { transform: translateX(-2px); }
                50% { transform: translateX(2px); }
                75% { transform: translateX(-1px); }
                100% { transform: translateX(0); }
            }
            .modif-reveal-anim {
                animation: modifQuickShake .22s ease-out;
            }
            .modif-hide-anim {
                animation: modifQuickShake .20s ease-in;
            }
        `;
        document.head.appendChild(style);
    }

    // Generador de letras del abecedario para nombres de cooperativas
    let cooperativaLetterIndex = 0;
    const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

    function getNextCooperativaLetter() {
        if (cooperativaLetterIndex >= ALPHABET.length) {
            // Si se acaban las letras, empezar con AA, AB, AC...
            const first = Math.floor(cooperativaLetterIndex / ALPHABET.length) - 1;
            const second = cooperativaLetterIndex % ALPHABET.length;
            return ALPHABET[first] + ALPHABET[second];
        }
        return ALPHABET[cooperativaLetterIndex++];
    }

    function resetLetterIndex() {
        cooperativaLetterIndex = 0;
    }

    function getCardMaskLetter(card) {
        const allCards = document.querySelectorAll('.cooperative-card');
        const cardIndex = Math.max(0, Array.from(allCards).indexOf(card));
        return ALPHABET[cardIndex % ALPHABET.length] || 'A';
    }

    function buildPartialOriginalName(originalName) {
        const safeName = String(originalName || '').trim();
        if (!safeName) return '';

        const words = safeName.split(/\s+/).filter(Boolean);
        if (!words.length) return '';

        const firstWord = words[0];
        const secondWord = words[1] || '';

        if (secondWord) {
            return `${firstWord} ${secondWord.charAt(0).toUpperCase()}`;
        }

        return firstWord.charAt(0).toUpperCase();
    }

    function getMaskedNameForCard(card, coopData, fallbackOriginalName) {
        const originalName = (coopData && coopData.nombre) || fallbackOriginalName || '';
        const partialName = buildPartialOriginalName(originalName);
        if (partialName) return partialName;
        return `Cooperativa ${getCardMaskLetter(card)}`;
    }

    function getMaskInitialForCard(card, coopData, fallbackOriginalName) {
        const originalName = (coopData && coopData.nombre) || fallbackOriginalName || '';
        const safeName = String(originalName || '').trim();
        if (!safeName) return getCardMaskLetter(card);

        const words = safeName.split(/\s+/).filter(Boolean);
        const sourceWord = words[1] || words[0] || '';
        const initial = sourceWord.charAt(0).toUpperCase();
        return initial || getCardMaskLetter(card);
    }

    function applyGradientPlaceholderStyles(gradientDiv, logoData, card, coopData, fallbackOriginalName) {
        if (!gradientDiv) return;
        gradientDiv.style.backgroundImage = logoData.value;
        gradientDiv.style.width = '50px';
        gradientDiv.style.height = '50px';
        gradientDiv.style.borderRadius = '50%';
        gradientDiv.style.display = 'flex';
        gradientDiv.style.alignItems = 'center';
        gradientDiv.style.justifyContent = 'center';
        gradientDiv.style.color = '#fff';
        gradientDiv.style.fontSize = '1.5rem';
        gradientDiv.style.fontWeight = 'bold';
        gradientDiv.style.boxShadow = '0 2px 8px rgba(0,0,0,0.1)';
        gradientDiv.style.textShadow = '0 1px 3px rgba(0,0,0,0.3)';
        gradientDiv.style.cursor = 'pointer';
        gradientDiv.style.userSelect = 'none';
        gradientDiv.title = `Mantén ${Math.round(MODIF_CONFIG.HOLD_REVEAL_MS / 1000)}s para ver logo/nombre real`;
        gradientDiv.textContent = getMaskInitialForCard(card, coopData, fallbackOriginalName);
    }

    function applyQuickAnimation(el, className) {
        if (!el) return;
        el.classList.remove('modif-reveal-anim', 'modif-hide-anim');
        void el.offsetHeight;
        el.classList.add(className);
        setTimeout(() => el.classList.remove(className), 260);
    }

    function setLogoSourceWithFallback(logoImg, coopId) {
        if (!logoImg) return;
        const primarySrc = `/img/coop/${coopId}.png`;
        const fallbackSrc = '/img/coop/default.png';
        const testImage = new Image();
        testImage.onload = () => {
            logoImg.src = primarySrc;
        };
        testImage.onerror = () => {
            logoImg.src = fallbackSrc;
        };
        testImage.src = `${primarySrc}?modif_check=${Date.now()}`;
    }

    function revealOriginalIdentity(card, coopId, coopData) {
        const h3 = card.querySelector('.coop-info h3');
        const logoImg = card.querySelector('.coop-logo');
        const gradientDiv = card.querySelector('.coop-gradient-placeholder');
        if (h3) h3.textContent = coopData.nombre || 'Cooperativa';
        if (gradientDiv) gradientDiv.style.display = 'none';
        if (logoImg) {
            setLogoSourceWithFallback(logoImg, coopId);
            logoImg.style.display = 'block';
        }
        applyQuickAnimation(h3, 'modif-reveal-anim');
        applyQuickAnimation(logoImg, 'modif-reveal-anim');
        applyQuickAnimation(gradientDiv, 'modif-reveal-anim');
        card.dataset.modifRevealed = 'true';
    }

    function restoreMaskedIdentity(card, coopId, coopData) {
        const h3 = card.querySelector('.coop-info h3');
        const logoImg = card.querySelector('.coop-logo');
        let gradientDiv = card.querySelector('.coop-gradient-placeholder');
        if (h3) h3.textContent = getMaskedNameForCard(card, coopData, h3.textContent);
        if (logoImg) logoImg.style.display = 'none';

        if (!gradientDiv && logoImg && logoImg.parentNode) {
            gradientDiv = document.createElement('div');
            gradientDiv.className = 'coop-gradient-placeholder';
            logoImg.parentNode.insertBefore(gradientDiv, logoImg);
        }

        const logoData = getCooperativeLogo(coopId, coopData);
        if (logoData.type === 'gradient') {
            applyGradientPlaceholderStyles(gradientDiv, logoData, card, coopData, h3 ? h3.textContent : '');
        }
        applyQuickAnimation(h3, 'modif-hide-anim');
        applyQuickAnimation(logoImg, 'modif-hide-anim');
        applyQuickAnimation(gradientDiv, 'modif-hide-anim');
        card.dataset.modifRevealed = 'false';
    }

    function bindHoldToReveal(card, coopId, coopData) {
        if (!card || card.dataset.modifHoldBound === 'true') return;

        const target = card.querySelector('.coop-gradient-placeholder') || card.querySelector('.coop-logo');
        if (!target) return;

        let holdTimer = null;
        let hideTimer = null;
        let isPressing = false;
        let revealed = false;
        let startX = 0;
        let startY = 0;
        let activePointerId = null;

        const clearHoldTimer = () => {
            if (holdTimer) {
                clearTimeout(holdTimer);
                holdTimer = null;
            }
        };

        const clearHideTimer = () => {
            if (hideTimer) {
                clearTimeout(hideTimer);
                hideTimer = null;
            }
        };

        const scheduleHideAfterRelease = () => {
            clearHideTimer();
            hideTimer = setTimeout(() => {
                if (revealed) {
                    restoreMaskedIdentity(card, coopId, coopData);
                    revealed = false;
                }
                hideTimer = null;
            }, MODIF_CONFIG.HOLD_REVEAL_STICKY_MS);
        };

        const endPress = () => {
            isPressing = false;
            activePointerId = null;
            clearHoldTimer();
            if (revealed) {
                scheduleHideAfterRelease();
            }
        };

        const startPress = (e) => {
            if (e && e.button !== undefined && e.button !== 0) return;
            isPressing = true;
            startX = (e && typeof e.clientX === 'number') ? e.clientX : 0;
            startY = (e && typeof e.clientY === 'number') ? e.clientY : 0;
            activePointerId = (e && e.pointerId !== undefined) ? e.pointerId : null;
            clearHideTimer();
            if (target.setPointerCapture && activePointerId !== null) {
                try { target.setPointerCapture(activePointerId); } catch (err) {}
            }
            clearHoldTimer();
            holdTimer = setTimeout(() => {
                if (!isPressing) return;
                revealOriginalIdentity(card, coopId, coopData);
                revealed = true;
            }, MODIF_CONFIG.HOLD_REVEAL_MS);
        };

        const onPointerMove = (e) => {
            if (!isPressing || revealed) return;
            if (activePointerId !== null && e.pointerId !== activePointerId) return;
            const dx = Math.abs((typeof e.clientX === 'number' ? e.clientX : startX) - startX);
            const dy = Math.abs((typeof e.clientY === 'number' ? e.clientY : startY) - startY);
            const distance = Math.hypot(dx, dy);
            if (distance > MODIF_CONFIG.HOLD_MOVE_TOLERANCE_PX) {
                endPress();
            }
        };

        target.addEventListener('pointerdown', startPress);
        target.addEventListener('pointermove', onPointerMove);
        target.addEventListener('pointerup', endPress);
        target.addEventListener('pointercancel', endPress);

        card.dataset.modifHoldBound = 'true';
    }

    // ========== FUNCIONES DE SUSTITUCIÓN ==========

    /**
     * Obtiene el nombre sustituido de una cooperativa
     * @param {string} coopId - ID de la cooperativa
     * @param {object} coopData - Datos de la cooperativa desde coop.json
     * @returns {string} - Nombre original o sustituido
     */
    function getCooperativeName(coopId, coopData) {
        // Si el sistema está inactivo, retornar nombre original
        if (!MODIF_CONFIG.ACTIVE) {
            return coopData.nombre || 'Cooperativa';
        }

        // Si la cooperativa tiene permiso explícito, usar nombre real
        if (coopData.permiso === true || coopData.permiso === 'true') {
            return coopData.nombre || 'Cooperativa';
        }

        // Mostrar nombre original parcial (ej: "Coop Riobamba" -> "Coop R")
        const partialName = buildPartialOriginalName(coopData.nombre);
        return partialName || 'Cooperativa';
    }

    /**
     * Obtiene el logo o color de fondo para una cooperativa
     * @param {string} coopId - ID de la cooperativa
     * @param {object} coopData - Datos de la cooperativa desde coop.json
     * @returns {object} - { type: 'image'|'gradient', value: string }
     */
    function getCooperativeLogo(coopId, coopData) {
        // Si el sistema está inactivo, usar imagen original
        if (!MODIF_CONFIG.ACTIVE) {
            return {
                type: 'image',
                value: `/img/coop/${coopId}.png`
            };
        }

        // Si la cooperativa tiene permiso explícito, usar imagen real
        if (coopData.permiso === true || coopData.permiso === 'true') {
            return {
                type: 'image',
                value: `/img/coop/${coopId}.png`
            };
        }

        // Usar gradiente de colores
        const color1 = coopData.color1 || MODIF_CONFIG.DEFAULT_GRADIENT.color1;
        const color2 = coopData.color2 || MODIF_CONFIG.DEFAULT_GRADIENT.color2;

        return {
            type: 'gradient',
            value: `linear-gradient(135deg, ${color1} 0%, ${color2} 100%)`
        };
    }

    /**
     * Oculta/enmascara números de teléfono
     * @param {string|array} phoneNumbers - Número(s) de teléfono
     * @param {object} coopData - Datos de la cooperativa
     * @returns {string|array} - Número original o enmascarado
     */
    function maskPhoneNumber(phoneNumbers, coopData) {
        // Si el sistema está inactivo, retornar número original
        if (!MODIF_CONFIG.ACTIVE) {
            return phoneNumbers;
        }

        // Si la cooperativa tiene permiso, mostrar números reales
        if (coopData.permiso === true || coopData.permiso === 'true') {
            return phoneNumbers;
        }

        // Enmascarar números
        if (Array.isArray(phoneNumbers)) {
            return phoneNumbers.map(() => '*** *** ****');
        }
        return phoneNumbers ? '*** *** ****' : '';
    }

    /**
     * Aplica las sustituciones a una tarjeta de cooperativa ya renderizada
     * @param {HTMLElement} card - Elemento DOM de la tarjeta
     * @param {string} coopId - ID de la cooperativa
     * @param {object} coopData - Datos de la cooperativa
     */
    function applyModificationsToCard(card, coopId, coopData) {
        if (!card || !MODIF_CONFIG.ACTIVE) return;

        // Si tiene permiso, no modificar nada
        if (coopData.permiso === true || coopData.permiso === 'true') return;

        // 1. Modificar nombre en el h3
        const h3 = card.querySelector('.coop-info h3');
        if (h3) {
            h3.textContent = getMaskedNameForCard(card, coopData, h3.textContent);
        }

        // 2. Modificar logo/imagen
        const logoImg = card.querySelector('.coop-logo');
        if (logoImg) {
            const logoData = getCooperativeLogo(coopId, coopData);
            
            if (logoData.type === 'gradient') {
                // Ocultar imagen y aplicar gradiente al contenedor
                logoImg.style.display = 'none';
                
                // Crear div con gradiente si no existe
                let gradientDiv = card.querySelector('.coop-gradient-placeholder');
                if (!gradientDiv) {
                    gradientDiv = document.createElement('div');
                    gradientDiv.className = 'coop-gradient-placeholder';
                    logoImg.parentNode.insertBefore(gradientDiv, logoImg);
                }

                applyGradientPlaceholderStyles(gradientDiv, logoData, card, coopData, h3 ? h3.textContent : '');
            }
        }

        // 2.1 Mantener presionado 2s sobre logo enmascarado para revelar temporalmente datos reales
        bindHoldToReveal(card, coopId, coopData);

        // 3. Enmascarar teléfonos en el modal de información
        const infoContainer = card.querySelector('.info-container');
        if (infoContainer) {
            // Buscar todos los enlaces de teléfono (safe-link con data-url="tel:...")
            const phoneLinks = infoContainer.querySelectorAll('a.safe-link[data-url^="tel:"]');
            phoneLinks.forEach(link => {
                // Guardar el data-url original para mantener funcionalidad
                const phoneUrl = link.getAttribute('data-url');
                
                // Reemplazar el contenido con solo el ícono de teléfono
                link.innerHTML = '<i class="fas fa-phone"></i>';
                link.style.color = '#2c4f9e';
                link.style.fontSize = '1.1rem';
                link.style.textDecoration = 'none';
                link.title = 'Llamar';
            });
            
            // Buscar todos los spans de teléfono (phone-display con data-phone)
            const phoneSpans = infoContainer.querySelectorAll('span.phone-display[data-phone]');
            phoneSpans.forEach(span => {
                // Guardar el número para mantener funcionalidad
                const phoneNumber = span.getAttribute('data-phone');
                
                // Reemplazar el contenido con solo el ícono de teléfono
                span.innerHTML = '<i class="fas fa-phone"></i>';
                span.style.color = '#2c4f9e';
                span.style.fontSize = '1.1rem';
                span.title = 'Llamar';
            });
        }
    }

    /**
     * Aplica las sustituciones a las tarjetas del modal de favoritos
     */
    function applyModificationsToFavorites() {
        if (!MODIF_CONFIG.ACTIVE) return;

        const favoriteCards = document.querySelectorAll('.favorite-route-card');
        if (!favoriteCards.length) return;

        const allCoops = window.appData?.cooperativas || {};
        
        favoriteCards.forEach((card, index) => {
            // Una tarjeta normal tiene un solo nombre de cooperativa; una
            // tarjeta de transbordo (favorite-route-card--connection) tiene
            // DOS, uno por tramo. querySelectorAll cubre ambos casos.
            const coopNameSpans = card.querySelectorAll('.favorite-coop');
            if (!coopNameSpans.length) return;

            coopNameSpans.forEach((coopNameSpan, legIndex) => {
                const originalName = coopNameSpan.textContent.trim();

                // Buscar en coop.json si esta cooperativa tiene permiso
                let coopData = null;

                // Intentar encontrar el ID de la cooperativa por su nombre
                for (const data of Object.values(allCoops)) {
                    if (data.nombre === originalName) {
                        coopData = data;
                        break;
                    }
                }

                // Si no se encontró o no tiene permiso, aplicar sustitución
                if (!coopData || (coopData.permiso !== true && coopData.permiso !== 'true')) {
                    const partialName = buildPartialOriginalName(originalName);
                    coopNameSpan.textContent = partialName || `Cooperativa ${String.fromCharCode(65 + index + legIndex)}`;
                    coopNameSpan.style.fontStyle = 'italic';
                    coopNameSpan.style.opacity = '0.8';
                }
            });
        });

    }

    // ========== INTEGRACIÓN CON EL SISTEMA EXISTENTE ==========

    /**
     * Observa cambios en el DOM para detectar nuevas tarjetas de cooperativas y favoritos
     */
    function observeCooperativeCards() {
        // Observer para detectar cuando se añaden tarjetas al DOM
        const observer = new MutationObserver((mutations) => {
            if (!MODIF_CONFIG.ACTIVE) return;

            mutations.forEach((mutation) => {
                mutation.addedNodes.forEach((node) => {
                    // Si es una tarjeta de cooperativa
                    if (node.nodeType === 1 && node.classList?.contains('cooperative-card')) {
                        processCard(node);
                    }
                    // Si es una tarjeta de favorito
                    if (node.nodeType === 1 && node.classList?.contains('favorite-route-card')) {
                        applyModificationsToFavorites();
                    }
                    // Si es un contenedor que puede contener tarjetas
                    if (node.nodeType === 1 && node.querySelectorAll) {
                        const cards = node.querySelectorAll('.cooperative-card');
                        cards.forEach(card => processCard(card));
                        
                        // También procesar favoritos si se agregaron
                        const favoriteCards = node.querySelectorAll('.favorite-route-card');
                        if (favoriteCards.length > 0) {
                            applyModificationsToFavorites();
                        }
                    }
                });
            });
        });

        // Observar el contenedor de cooperativas y el body completo
        const targetNode = document.getElementById('cooperative-section') || document.body;
        observer.observe(targetNode, {
            childList: true,
            subtree: true
        });

        // También observar específicamente el modal de favoritos si existe
        const favoriteModal = document.getElementById('favorite-routes-modal');
        if (favoriteModal) {
            observer.observe(favoriteModal, {
                childList: true,
                subtree: true
            });
        }

        // Observer adicional para cuando se cree el modal de favoritos
        const bodyObserver = new MutationObserver(() => {
            const favModal = document.getElementById('favorite-routes-modal');
            if (favModal && !favModal.dataset.modifObserved) {
                favModal.dataset.modifObserved = 'true';
                observer.observe(favModal, {
                    childList: true,
                    subtree: true
                });
                applyModificationsToFavorites();
            }
        });

        bodyObserver.observe(document.body, {
            childList: true,
            subtree: true
        });

    }

    /**
     * Procesa una tarjeta individual
     */
    function processCard(card) {
        if (!card || card.dataset.modifProcessed) return;
        
        // Marcar como procesada para evitar duplicados
        card.dataset.modifProcessed = 'true';

        // Obtener índice y datos
        const allCards = document.querySelectorAll('.cooperative-card');
        const cardIndex = Array.from(allCards).indexOf(card);
        
        // Intentar obtener ID de cooperativa desde el header
        const header = card.querySelector('.coop-header');
        const dataIndex = header?.getAttribute('data-index');
        
        // Obtener datos de la cooperativa
        const terminal = window.appData?.currentTerminal;
        if (!terminal || !terminal.cooperativas) return;

        const coop = terminal.cooperativas[cardIndex];
        if (!coop) return;

        const coopData = window.appData?.cooperativas?.[coop.id] || {};
        
        // Aplicar modificaciones
        applyModificationsToCard(card, coop.id, coopData);
        
    }

    /**
     * Intercepta el renderizado de cooperativas para aplicar modificaciones
     */
    function interceptCooperativeRendering() {
        // Intentar interceptar después de un delay
        setTimeout(() => {
            const originalRenderCooperatives = window.renderCooperatives;

            if (!originalRenderCooperatives) {
                console.warn('[MODIF] renderCooperatives no encontrada');
                return;
            }

            // Reemplazar con versión interceptada
            window.renderCooperatives = function(...args) {
                // Resetear marcas de procesado
                document.querySelectorAll('.cooperative-card').forEach(card => {
                    delete card.dataset.modifProcessed;
                });

                // Ejecutar renderizado original
                originalRenderCooperatives.apply(this, args);

                // Si el sistema está activo, procesar tarjetas
                if (MODIF_CONFIG.ACTIVE) {
                    setTimeout(() => {
                        const cards = document.querySelectorAll('.cooperative-card');
                        cards.forEach(card => processCard(card));
                    }, 150);
                }
            };

        }, 500);
    }

    // ========== INICIALIZACIÓN ==========
    
    function init() {
        ensureModifDynamicStyles();
        if (!MODIF_CONFIG.ACTIVE) {
            return;
        }

        // Paso 1: Activar observer inmediatamente
        observeCooperativeCards();
        
        // Paso 2: Interceptar renderCooperatives cuando esté disponible
        interceptCooperativeRendering();

        // Paso 3: Procesar tarjetas existentes si ya están en el DOM
        setTimeout(() => {
            const existingCards = document.querySelectorAll('.cooperative-card');
            if (existingCards.length > 0) {
                existingCards.forEach(card => processCard(card));
            }
            
            // También procesar favoritos si existen
            const existingFavorites = document.querySelectorAll('.favorite-route-card');
            if (existingFavorites.length > 0) {
                applyModificationsToFavorites();
            }
        }, 1000);
    }

    // Exponer API pública
    window.MODIF = {
        config: MODIF_CONFIG,
        enable: function() {
            MODIF_CONFIG.ACTIVE = true;
            
            // Reiniciar sistema
            init();
            
            // Procesar tarjetas existentes
            setTimeout(() => {
                const cards = document.querySelectorAll('.cooperative-card');
                cards.forEach(card => {
                    delete card.dataset.modifProcessed;
                    processCard(card);
                });
                
                // También favoritos
                applyModificationsToFavorites();
            }, 100);
        },
        disable: function() {
            MODIF_CONFIG.ACTIVE = false;
            
            // Recargar página para restaurar datos originales
            if (confirm('Para restaurar los datos originales, la página se recargará. ¿Continuar?')) {
                location.reload();
            }
        },
        applyToCard: applyModificationsToCard,
        getCooperativeName: getCooperativeName,
        getCooperativeLogo: getCooperativeLogo,
        applyToFavorites: applyModificationsToFavorites,
        processAllCards: function() {
            const cards = document.querySelectorAll('.cooperative-card');
            cards.forEach(card => {
                delete card.dataset.modifProcessed;
                processCard(card);
            });
            
            // También procesar favoritos
            applyModificationsToFavorites();
        },
        test: function() {
            console.log('[MODIF] 🧪 DIAGNÓSTICO DEL SISTEMA:');
            console.log('1. Estado ACTIVE:', MODIF_CONFIG.ACTIVE);
            console.log('2. window.appData existe:', !!window.appData);
            console.log('3. window.renderCooperatives existe:', !!window.renderCooperatives);
            console.log('4. Tarjetas en DOM:', document.querySelectorAll('.cooperative-card').length);
            console.log('5. Terminal actual:', window.appData?.currentTerminal?.nombre || 'ninguno');
            
            const cards = document.querySelectorAll('.cooperative-card');
            console.log('6. Tarjetas procesadas:', Array.from(cards).filter(c => c.dataset.modifProcessed).length);
            
            return {
                active: MODIF_CONFIG.ACTIVE,
                appData: !!window.appData,
                renderFunc: !!window.renderCooperatives,
                cardsInDOM: cards.length,
                cardsProcessed: Array.from(cards).filter(c => c.dataset.modifProcessed).length
            };
        }
    };

    // Iniciar
    init();

})();
