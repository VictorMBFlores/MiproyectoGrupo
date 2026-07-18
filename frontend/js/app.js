(() => {
  const API = '';
  let state = {
    user: null,
    token: localStorage.getItem('token'),
    groups: [],
    currentGroup: null,
    currentView: 'dashboard',
    calendar: { month: new Date().getMonth() + 1, year: new Date().getFullYear(), events: [] },
    notes: [],
    members: [],
    schedules: [],
    viewingScheduleUser: null,
  };

  const $ = (sel) => document.querySelector(sel);
  const app = () => $('#app');

  function toast(msg, type = 'success') {
    const t = $('#toast');
    t.textContent = msg;
    t.className = `toast ${type} show`;
    setTimeout(() => t.classList.remove('show'), 3000);
  }

  async function api(path, opts = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (state.token) headers['Authorization'] = `Bearer ${state.token}`;
    const res = await fetch(`${API}${path}`, { ...opts, headers });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Error');
    return data;
  }

  function getInitials(name) {
    return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
  }

  function formatDate(d) {
    const date = new Date(d + 'T00:00:00');
    return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function to12h(time24) {
    if (!time24) return '';
    const [h, m] = time24.split(':').map(Number);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
    return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
  }

  function to24h(hour, min, ampm) {
    let h = parseInt(hour);
    if (ampm === 'AM' && h === 12) h = 0;
    else if (ampm === 'PM' && h !== 12) h += 12;
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }

  // AUTH
  function renderAuth() {
    app().innerHTML = `
      <div class="auth-container">
        <div class="auth-card">
          <div class="auth-logo">
            <h1>Team</h1>
            <p>Tu grupo de amigos, siempre conectados</p>
          </div>
          <div class="auth-tabs">
            <button class="auth-tab active" onclick="window._authTab('login')">Entrar</button>
            <button class="auth-tab" onclick="window._authTab('register')">Registrarse</button>
          </div>
          <div id="auth-error" class="error-msg"></div>
          <div id="auth-form-login">
            <div class="form-group">
              <label>Usuario o Email</label>
              <input type="text" id="login-user" placeholder="Tu usuario o email" autocomplete="username">
            </div>
            <div class="form-group">
              <label>Contrasena</label>
              <input type="password" id="login-pass" placeholder="Tu contrasena" autocomplete="current-password">
            </div>
            <button class="btn btn-primary" style="width:100%;justify-content:center" onclick="window._login()">Entrar</button>
          </div>
          <div id="auth-form-register" style="display:none">
            <div class="form-group">
              <label>Nombre para mostrar</label>
              <input type="text" id="reg-name" placeholder="Como te llamas?">
            </div>
            <div class="form-group">
              <label>Usuario</label>
              <input type="text" id="reg-user" placeholder="Elige un usuario" autocomplete="username">
            </div>
            <div class="form-group">
              <label>Email</label>
              <input type="email" id="reg-email" placeholder="tu@email.com" autocomplete="email">
            </div>
            <div class="form-group">
              <label>Contrasena</label>
              <input type="password" id="reg-pass" placeholder="Minimo 6 caracteres" autocomplete="new-password">
            </div>
            <button class="btn btn-primary" style="width:100%;justify-content:center" onclick="window._register()">Crear cuenta</button>
          </div>
        </div>
      </div>
    `;
  }

  window._authTab = (tab) => {
    document.querySelectorAll('.auth-tab').forEach((t, i) => {
      t.classList.toggle('active', (tab === 'login' ? i === 0 : i === 1));
    });
    $('#auth-form-login').style.display = tab === 'login' ? 'block' : 'none';
    $('#auth-form-register').style.display = tab === 'register' ? 'block' : 'none';
    $('#auth-error').style.display = 'none';
  };

  window._login = async () => {
    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          username: $('#login-user').value.trim(),
          password: $('#login-pass').value,
        }),
      });
      state.token = data.token;
      state.user = data.user;
      localStorage.setItem('token', data.token);
      await loadGroups();
      renderApp();
    } catch (e) {
      const err = $('#auth-error');
      err.textContent = e.message;
      err.style.display = 'block';
    }
  };

  window._register = async () => {
    try {
      const data = await api('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          display_name: $('#reg-name').value.trim(),
          username: $('#reg-user').value.trim(),
          email: $('#reg-email').value.trim(),
          password: $('#reg-pass').value,
        }),
      });
      state.token = data.token;
      state.user = data.user;
      localStorage.setItem('token', data.token);
      await loadGroups();
      renderApp();
    } catch (e) {
      const err = $('#auth-error');
      err.textContent = e.message;
      err.style.display = 'block';
    }
  };

  window._logout = () => {
    state.user = null;
    state.token = null;
    state.groups = [];
    state.currentGroup = null;
    localStorage.removeItem('token');
    renderAuth();
  };

  // GROUPS
  async function loadGroups() {
    state.groups = await api('/api/groups');
  }

  window._selectGroup = async (id) => {
    state.currentGroup = state.groups.find(g => g.id === id);
    state.currentView = 'dashboard';
    await Promise.all([loadEvents(), loadNotes(), loadMembers()]);
    renderApp();
  };

  window._showCreateGroup = () => {
    openModal('Crear Grupo', `
      <div class="form-group">
        <label>Nombre del grupo</label>
        <input type="text" id="group-name" placeholder="Ej: Los Panas">
      </div>
      <div class="form-group">
        <label>Descripcion (opcional)</label>
        <textarea id="group-desc" placeholder="De que va el grupo?"></textarea>
      </div>
    `, async () => {
      const data = await api('/api/groups', {
        method: 'POST',
        body: JSON.stringify({
          name: $('#group-name').value.trim(),
          description: $('#group-desc').value.trim(),
        }),
      });
      await loadGroups();
      state.currentGroup = data;
      renderApp();
      toast('Grupo creado! Comparte el codigo: ' + data.invite_code);
    });
  };

  window._showJoinGroup = () => {
    openModal('Unirse a Grupo', `
      <div class="form-group">
        <label>Codigo de invitacion</label>
        <input type="text" id="join-code" placeholder="Ej: AB3C7K9F" maxlength="8" style="text-transform:uppercase;text-align:center;font-size:20px;letter-spacing:4px;font-family:monospace">
      </div>
    `, async () => {
      const data = await api('/api/groups/join', {
        method: 'POST',
        body: JSON.stringify({ invite_code: $('#join-code').value.trim() }),
      });
      await loadGroups();
      state.currentGroup = data;
      renderApp();
      toast('Te uniste al grupo!');
    });
  };

  // EVENTS
  function normalizeDate(d) {
    if (!d) return '';
    if (typeof d === 'string') return d.slice(0, 10);
    return new Date(d).toISOString().slice(0, 10);
  }

  async function loadEvents() {
    if (!state.currentGroup) return;
    const { month, year } = state.calendar;
    const events = await api(`/api/calendar/${state.currentGroup.id}?month=${month}&year=${year}`);
    state.calendar.events = events.map(e => ({ ...e, event_date: normalizeDate(e.event_date) }));
  }

  window._prevMonth = async () => {
    state.calendar.month--;
    if (state.calendar.month < 1) { state.calendar.month = 12; state.calendar.year--; }
    await loadEvents();
    renderApp();
  };

  window._nextMonth = async () => {
    state.calendar.month++;
    if (state.calendar.month > 12) { state.calendar.month = 1; state.calendar.year++; }
    await loadEvents();
    renderApp();
  };

  window._showAddEvent = (date) => {
    const d = date || new Date().toISOString().slice(0, 10);
    openModal('Nuevo Evento', `
      <div class="form-group">
        <label>Titulo</label>
        <input type="text" id="event-title" placeholder="Que pasa?">
      </div>
      <div class="form-group">
        <label>Descripcion</label>
        <textarea id="event-desc" placeholder="Detalles del evento"></textarea>
      </div>
      <div class="form-group">
        <label>Fecha</label>
        <input type="date" id="event-date" value="${d}">
      </div>
      <div class="form-group">
        <label>Hora (opcional)</label>
        <div style="display:flex;gap:8px;align-items:center">
          <select id="event-hour" style="width:auto;flex:1">
            ${Array.from({length:12},(_,i)=>`<option value="${i+1}">${i+1}</option>`).join('')}
          </select>
          <span style="font-size:20px;font-weight:bold;color:var(--text2)">:</span>
          <select id="event-min" style="width:auto;flex:1">
            <option value="00">00</option>
            <option value="15">15</option>
            <option value="30">30</option>
            <option value="45">45</option>
          </select>
          <select id="event-ampm" style="width:auto;flex:1">
            <option value="AM">AM</option>
            <option value="PM">PM</option>
          </select>
        </div>
      </div>
      <div class="form-group">
        <label>Tipo</label>
        <select id="event-type">
          <option value="event">Evento</option>
          <option value="birthday">Cumpleanos</option>
          <option value="plan">Plan</option>
          <option value="reminder">Recordatorio</option>
        </select>
      </div>
      <div class="form-group">
        <label>Color</label>
        <div class="color-picker">
          ${['#6C63FF','#FF6B6B','#4ECDC4','#FFD93D','#A8E6CF','#FF8B94','#6C5CE7','#00B894'].map(c =>
            `<div class="color-option ${c === '#6C63FF' ? 'selected' : ''}" style="background:${c}" onclick="document.querySelectorAll('.color-option').forEach(e=>e.classList.remove('selected'));this.classList.add('selected');this.dataset.color='${c}'" data-color="${c}"></div>`
          ).join('')}
        </div>
      </div>
    `, async () => {
      const hour = $('#event-hour').value;
      const min = $('#event-min').value;
      const ampm = $('#event-ampm').value;
      const event_time = `${hour}:${min}` ? to24h(hour, min, ampm) : null;

      await api(`/api/calendar/${state.currentGroup.id}`, {
        method: 'POST',
        body: JSON.stringify({
          title: $('#event-title').value.trim(),
          description: $('#event-desc').value.trim(),
          event_date: $('#event-date').value,
          event_time: event_time,
          event_type: $('#event-type').value,
          color: document.querySelector('.color-option.selected')?.dataset.color || '#6C63FF',
        }),
      });
      await loadEvents();
      renderApp();
      closeModal();
      toast('Evento creado!');
    });
  };

  window._deleteEvent = async (id) => {
    if (!confirm('Eliminar este evento?')) return;
    await api(`/api/calendar/${state.currentGroup.id}/${id}`, { method: 'DELETE' });
    await loadEvents();
    renderApp();
    toast('Evento eliminado');
  };

  // NOTES
  async function loadNotes() {
    if (!state.currentGroup) return;
    state.notes = await api(`/api/notes/${state.currentGroup.id}`);
  }

  window._showAddNote = () => {
    openModal('Nueva Nota', `
      <div class="form-group">
        <label>Titulo</label>
        <input type="text" id="note-title" placeholder="Titulo de la nota">
      </div>
      <div class="form-group">
        <label>Contenido</label>
        <textarea id="note-content" placeholder="Escribe tu nota aqui..." style="min-height:120px"></textarea>
      </div>
      <div class="form-group">
        <label>Color</label>
        <div class="color-picker">
          ${['#FFD93D','#6C63FF','#FF6B6B','#4ECDC4','#A8E6CF','#FF8B94'].map(c =>
            `<div class="color-option ${c === '#FFD93D' ? 'selected' : ''}" style="background:${c}" onclick="document.querySelectorAll('.color-option').forEach(e=>e.classList.remove('selected'));this.classList.add('selected');this.dataset.color='${c}'" data-color="${c}"></div>`
          ).join('')}
        </div>
      </div>
    `, async () => {
      await api(`/api/notes/${state.currentGroup.id}`, {
        method: 'POST',
        body: JSON.stringify({
          title: $('#note-title').value.trim(),
          content: $('#note-content').value.trim(),
          color: document.querySelector('.color-option.selected')?.dataset.color || '#FFD93D',
        }),
      });
      await loadNotes();
      renderApp();
      closeModal();
      toast('Nota creada!');
    });
  };

  window._pinNote = async (id, pinned) => {
    await api(`/api/notes/${state.currentGroup.id}/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ is_pinned: !pinned }),
    });
    await loadNotes();
    renderApp();
  };

  window._deleteNote = async (id) => {
    if (!confirm('Eliminar esta nota?')) return;
    await api(`/api/notes/${state.currentGroup.id}/${id}`, { method: 'DELETE' });
    await loadNotes();
    renderApp();
    toast('Nota eliminada');
  };

  // SCHEDULES
  const SCHED_TIMES = [
    '06:45 AM','07:35 AM','08:25 AM','09:20 AM','10:10 AM','11:05 AM',
    '11:55 AM','12:45 PM','01:30 PM','02:50 PM','03:45 PM','04:40 PM',
    '05:35 PM','06:30 PM','07:25 PM','08:20 PM'
  ];
  const SCHED_STARTS = SCHED_TIMES.map(t => {
    const [time, period] = t.split(' ');
    let [h, m] = time.split(':').map(Number);
    if (period === 'PM' && h !== 12) h += 12;
    if (period === 'AM' && h === 12) h = 0;
    return h * 60 + m;
  });

  function getSchedIndex(time24) {
    const [h, m] = time24.split(':').map(Number);
    const mins = h * 60 + m;
    for (let i = SCHED_STARTS.length - 1; i >= 0; i--) {
      if (mins >= SCHED_STARTS[i]) return i;
    }
    return 0;
  }

  function getSchedSpan(start, end) {
    const [sh, sm] = start.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    const dur = (eh * 60 + em) - (sh * 60 + sm);
    return Math.max(1, Math.round(dur / 50));
  }

  async function loadSchedules(userId) {
    const schedules = await api(`/api/schedules/${userId}`);
    state.schedules = schedules;
    return schedules;
  }

  window._showAddSchedule = () => {
    const dayNames = ['Lunes','Martes','Miercoles','Jueves','Viernes','Sabado','Domingo'];
    const hours12 = ['06','07','08','09','10','11','12','01','02','03','04','05','06','07','08','09'];
    const mins = ['00','05','10','15','20','25','30','35','40','45','50','55'];

    openModal('Agregar Materia', `
      <div class="form-group">
        <label>Materia</label>
        <input type="text" id="sched-subject" placeholder="Ej: Calculo II">
      </div>
      <div class="form-group">
        <label>Grupo</label>
        <input type="text" id="sched-group" placeholder="Ej: A, D, F" maxlength="5" style="text-transform:uppercase">
      </div>
      <div class="form-group">
        <label>Dia</label>
        <select id="sched-day">
          ${dayNames.map((d,i) => `<option value="${i}">${d}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label>Hora inicio</label>
        <div style="display:flex;gap:6px;align-items:center">
          <select id="sched-start-h" style="flex:1">
            ${hours12.map((h,i)=>`<option value="${h}" ${i===3?'selected':''}>${h}</option>`).join('')}
          </select>
          <span style="font-weight:bold">:</span>
          <select id="sched-start-m" style="flex:1">
            ${mins.map(m=>`<option value="${m}">${m}</option>`).join('')}
          </select>
          <select id="sched-start-ampm" style="flex:1"><option value="AM">AM</option><option value="PM">PM</option></select>
        </div>
      </div>
      <div class="form-group">
        <label>Hora fin</label>
        <div style="display:flex;gap:6px;align-items:center">
          <select id="sched-end-h" style="flex:1">
            ${hours12.map((h,i)=>`<option value="${h}" ${i===6?'selected':''}>${h}</option>`).join('')}
          </select>
          <span style="font-weight:bold">:</span>
          <select id="sched-end-m" style="flex:1">
            ${mins.map(m=>`<option value="${m}">${m}</option>`).join('')}
          </select>
          <select id="sched-end-ampm" style="flex:1"><option value="AM">AM</option><option value="PM" selected>PM</option></select>
        </div>
      </div>
      <div class="form-group">
        <label>Aula</label>
        <input type="text" id="sched-classroom" placeholder="Ej: C31">
      </div>
      <div class="form-group">
        <label>Profesor</label>
        <input type="text" id="sched-professor" placeholder="Ej: Dr. Garcia">
      </div>
    `, async () => {
      const start_time = to24h($('#sched-start-h').value, $('#sched-start-m').value, $('#sched-start-ampm').value);
      const end_time = to24h($('#sched-end-h').value, $('#sched-end-m').value, $('#sched-end-ampm').value);

      await api('/api/schedules', {
        method: 'POST',
        body: JSON.stringify({
          subject: $('#sched-subject').value.trim(),
          group_name: $('#sched-group').value.trim(),
          day_of_week: parseInt($('#sched-day').value),
          start_time,
          end_time,
          classroom: $('#sched-classroom').value.trim(),
          professor: $('#sched-professor').value.trim(),
        }),
      });
      await loadSchedules(state.user.id);
      closeModal();
      renderApp();
      toast('Materia agregada!');
    });
  };

  window._deleteSchedule = async (id) => {
    if (!confirm('Eliminar esta materia?')) return;
    await api(`/api/schedules/${id}`, { method: 'DELETE' });
    await loadSchedules(state.user.id);
    renderApp();
    toast('Materia eliminada');
  };

  window._viewSchedule = async (userId, userName) => {
    state.viewingScheduleUser = { id: userId, name: userName };
    const schedules = await api(`/api/schedules/${userId}`);
    renderScheduleModal(userName, schedules, userId === state.user.id);
  };

  function renderScheduleModal(userName, schedules, isOwn) {
    const dayNames = ['LUNES','MARTES','MIERCOLES','JUEVES','VIERNES','SABADO'];

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal" style="max-width:960px">
        <div style="background:var(--primary);padding:16px 24px;display:flex;align-items:center;justify-content:space-between;border-radius:12px 12px 0 0">
          <div style="color:white;font-size:18px;font-weight:700">
            HORARIO DE ${userName.toUpperCase()}
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            ${isOwn ? '<button class="btn btn-sm" id="add-sched-btn" style="background:white;color:var(--primary);font-weight:700;border:none;cursor:pointer;padding:6px 14px;font-size:12px">+ MATERIA</button>' : ''}
            <button onclick="this.closest('.modal-overlay').remove()" style="background:none;border:none;color:white;font-size:22px;cursor:pointer">&times;</button>
          </div>
        </div>
        ${schedules.length === 0 ? '<div style="text-align:center;padding:60px 20px;color:var(--text2);font-size:14px">No tiene horario configurado</div>' : `
        <div style="overflow-x:auto;padding:0">
          <table style="width:100%;border-collapse:collapse;font-size:12px;min-width:750px">
            <thead>
              <tr>
                <th style="background:var(--bg3);border:1px solid var(--border);padding:10px 8px;font-size:11px;font-weight:600;width:90px;text-align:center;color:var(--text2)">HORA</th>
                ${dayNames.map(d => `<th style="background:var(--bg3);border:1px solid var(--border);padding:10px 8px;color:var(--primary);font-weight:700;font-size:12px;text-align:center;letter-spacing:0.5px">${d}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${SCHED_TIMES.map((time, rowIdx) => {
                return `<tr style="height:52px">
                  <td style="border:1px solid var(--border);text-align:center;font-weight:600;font-size:11px;color:var(--text2);background:var(--bg);padding:4px">${time}</td>
                  ${Array.from({length:6}, (_, dayI) => {
                    const sched = schedules.find(s => {
                      const sIdx = getSchedIndex(s.start_time.slice(0,5));
                      return s.day_of_week === dayI && sIdx === rowIdx;
                    });
                    if (sched) {
                      const span = getSchedSpan(sched.start_time.slice(0,5), sched.end_time.slice(0,5));
                      const alreadyHandled = rowIdx > 0 && schedules.find(s => {
                        const prevIdx = getSchedIndex(s.start_time.slice(0,5));
                        return s.day_of_week === dayI && prevIdx < rowIdx && prevIdx + getSchedSpan(s.start_time.slice(0,5), s.end_time.slice(0,5)) > rowIdx;
                      });
                      if (alreadyHandled) return '';
                      return `<td rowspan="${span}" style="border:1px solid var(--border);text-align:center;padding:8px 6px;vertical-align:middle;background:#0d0d1a;color:white;border-radius:0">
                        <div style="font-weight:700;font-size:13px;line-height:1.3">${sched.subject}</div>
                        ${sched.group_name ? `<div style="font-size:11px;opacity:0.9;margin-top:2px">Grupo ${sched.group_name}</div>` : ''}
                        <div style="font-size:10px;opacity:0.8;margin-top:4px;text-align:right">${sched.classroom}</div>
                      </td>`;
                    }
                    const blocked = schedules.find(s => {
                      const sIdx = getSchedIndex(s.start_time.slice(0,5));
                      const span = getSchedSpan(s.start_time.slice(0,5), s.end_time.slice(0,5));
                      return s.day_of_week === dayI && sIdx < rowIdx && sIdx + span > rowIdx;
                    });
                    if (blocked) return '';
                    return `<td style="border:1px solid var(--border);background:var(--card)"></td>`;
                  }).join('')}
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
        `}
      </div>
    `;
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('active'));
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
    if (isOwn) {
      overlay.querySelector('#add-sched-btn')?.addEventListener('click', () => {
        overlay.remove();
        window._showAddSchedule();
      });
    }
  }

  // MEMBERS
  async function loadMembers() {
    if (!state.currentGroup) return;
    state.members = await api(`/api/groups/${state.currentGroup.id}/members`);
  }

  window._showInviteCode = () => {
    if (!state.currentGroup) return;
    openModal('Codigo de Invitacion', `
      <p style="color:var(--text2);text-align:center;margin-bottom:8px">Comparte este codigo con tus amigos para que se unan</p>
      <div class="invite-box">
        <div class="invite-code">${state.currentGroup.invite_code}</div>
        <button class="btn btn-outline btn-sm copy-btn" onclick="navigator.clipboard.writeText('${state.currentGroup.invite_code}');toast('Copiado!')">Copiar codigo</button>
      </div>
    `, null, 'Cerrar');
  };

  window._leaveGroup = async () => {
    if (!confirm('Seguro que quieres abandonar el grupo?')) return;
    await api(`/api/groups/${state.currentGroup.id}/leave`, { method: 'DELETE' });
    state.currentGroup = null;
    await loadGroups();
    renderApp();
    toast('Has abandonado el grupo');
  };

  // NAVIGATION
  window._nav = (view) => {
    state.currentView = view;
    renderApp();
  };

  // MODAL
  function openModal(title, bodyHtml, onConfirm, confirmText = 'Guardar') {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal">
        <div class="modal-header">
          <h2>${title}</h2>
          <button class="modal-close" onclick="this.closest('.modal-overlay').remove()">&times;</button>
        </div>
        <div class="modal-body">${bodyHtml}</div>
        ${onConfirm ? `
          <div class="modal-footer">
            <button class="btn btn-outline" onclick="this.closest('.modal-overlay').remove()">Cancelar</button>
            <button class="btn btn-primary" id="modal-confirm">${confirmText}</button>
          </div>
        ` : ''}
      </div>
    `;
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('active'));
    if (onConfirm) {
      overlay.querySelector('#modal-confirm').onclick = async () => {
        try {
          await onConfirm();
          overlay.remove();
        } catch (e) {
          toast(e.message, 'error');
        }
      };
    }
  }

  window.closeModal = () => {
    document.querySelector('.modal-overlay')?.remove();
  };

  // RENDER APP
  function renderApp() {
    if (!state.currentGroup) {
      renderDashboard();
    } else if (state.currentView === 'calendar') {
      renderCalendar();
    } else if (state.currentView === 'notes') {
      renderNotes();
    } else if (state.currentView === 'members') {
      renderMembers();
    } else {
      renderGroupDashboard();
    }
  }

  function renderSidebar() {
    return `
      <div class="sidebar">
        <div class="sidebar-header">
          <h2>Team</h2>
        </div>
        <div class="sidebar-nav">
          <button class="nav-item ${!state.currentGroup ? 'active' : ''}" onclick="window._selectGroup(null);window._nav('dashboard')">
            <span class="icon">🏠</span> Inicio
          </button>
        </div>
        <div class="sidebar-groups">
          <h3>Mis Grupos</h3>
          ${state.groups.map(g => `
            <button class="group-item ${state.currentGroup?.id === g.id ? 'active' : ''}" onclick="window._selectGroup(${g.id})">
              <div class="group-avatar" style="background:${g.avatar_color}">${getInitials(g.name)}</div>
              <span>${g.name}</span>
            </button>
          `).join('')}
          <button class="group-item" onclick="window._showCreateGroup()" style="color:var(--text2)">
            <span class="icon">+</span> Crear grupo
          </button>
          <button class="group-item" onclick="window._showJoinGroup()" style="color:var(--text2)">
            <span class="icon">🔗</span> Unirse
          </button>
        </div>
        <div class="sidebar-user">
          <div class="user-avatar" style="background:${state.user?.avatar_color || '#6C63FF'}">${getInitials(state.user?.display_name || state.user?.username || 'U')}</div>
          <div class="user-info">
            <div class="name">${state.user?.display_name || state.user?.username}</div>
            <div class="email">${state.user?.email}</div>
          </div>
          <button class="btn-ghost" onclick="window._logout()" title="Cerrar sesion" style="font-size:18px;background:none;border:none;cursor:pointer">⏻</button>
        </div>
      </div>
    `;
  }

  function renderDashboard() {
    app().innerHTML = `
      ${renderSidebar()}
      <div class="main-content">
        <div class="page-header">
          <div>
            <h1>Hola, ${state.user?.display_name || state.user?.username} 👋</h1>
            <p>Bienvenido a Team</p>
          </div>
        </div>
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-icon">👥</div>
            <div class="stat-value">${state.groups.length}</div>
            <div class="stat-label">Grupos</div>
          </div>
          <div class="stat-card">
            <div class="stat-icon">📅</div>
            <div class="stat-value">${state.groups.length}</div>
            <div class="stat-label">Calendarios</div>
          </div>
        </div>
        <div class="section-title">Tus Grupos</div>
        ${state.groups.length === 0 ? `
          <div class="empty-state">
            <div class="empty-icon">🏠</div>
            <h3>No tienes grupos aun</h3>
            <p>Crea un grupo o unete a uno con un codigo de invitacion</p>
            <div style="display:flex;gap:12px;justify-content:center">
              <button class="btn btn-primary" onclick="window._showCreateGroup()">Crear Grupo</button>
              <button class="btn btn-outline" onclick="window._showJoinGroup()">Unirse a Grupo</button>
            </div>
          </div>
        ` : `
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:20px">
            ${state.groups.map(g => `
              <div class="card" onclick="window._selectGroup(${g.id})" style="cursor:pointer">
                <div style="display:flex;align-items:center;gap:14px;margin-bottom:12px">
                  <div class="group-avatar" style="background:${g.avatar_color};width:48px;height:48px;font-size:20px">${getInitials(g.name)}</div>
                  <div>
                    <h3 style="font-size:18px">${g.name}</h3>
                    <span class="role-badge ${g.role}">${g.role}</span>
                  </div>
                </div>
                ${g.description ? `<p style="color:var(--text2);font-size:13px">${g.description}</p>` : ''}
              </div>
            `).join('')}
          </div>
        `}
      </div>
    `;
  }

  function renderGroupNav() {
    return `
      <div style="display:flex;gap:8px;margin-bottom:24px;flex-wrap:wrap">
        <button class="btn ${state.currentView === 'dashboard' ? 'btn-primary' : 'btn-outline'}" onclick="window._nav('dashboard')">📊 Resumen</button>
        <button class="btn ${state.currentView === 'calendar' ? 'btn-primary' : 'btn-outline'}" onclick="window._nav('calendar')">📅 Calendario</button>
        <button class="btn ${state.currentView === 'notes' ? 'btn-primary' : 'btn-outline'}" onclick="window._nav('notes')">📝 Notas</button>
        <button class="btn ${state.currentView === 'members' ? 'btn-primary' : 'btn-outline'}" onclick="window._nav('members')">👥 Miembros</button>
      </div>
    `;
  }

  function renderGroupDashboard() {
    app().innerHTML = `
      ${renderSidebar()}
      <div class="main-content">
        <div class="page-header">
          <div style="display:flex;align-items:center;gap:14px">
            <div class="group-avatar" style="background:${state.currentGroup.avatar_color};width:52px;height:52px;font-size:22px">${getInitials(state.currentGroup.name)}</div>
            <div>
              <h1>${state.currentGroup.name}</h1>
              <p>${state.currentGroup.description || 'Tu grupo de amigos'}</p>
            </div>
          </div>
          <div style="display:flex;gap:8px">
            <button class="btn btn-outline btn-sm" onclick="window._showInviteCode()">🔗 Invitar</button>
            <button class="btn btn-ghost btn-sm" onclick="window._leaveGroup()" style="color:var(--danger)">Salir</button>
          </div>
        </div>
        ${renderGroupNav()}
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-icon">👥</div>
            <div class="stat-value">${state.members.length}</div>
            <div class="stat-label">Miembros</div>
          </div>
          <div class="stat-card">
            <div class="stat-icon">📅</div>
            <div class="stat-value">${state.calendar.events.length}</div>
            <div class="stat-label">Eventos este mes</div>
          </div>
          <div class="stat-card">
            <div class="stat-icon">📝</div>
            <div class="stat-value">${state.notes.length}</div>
            <div class="stat-label">Notas</div>
          </div>
        </div>
        <div class="section-title">Ultimos eventos</div>
        ${state.calendar.events.length === 0 ? '<p style="color:var(--text2)">No hay eventos este mes</p>' : ''}
        ${state.calendar.events.slice(0, 5).map(e => `
          <div style="display:flex;align-items:center;gap:12px;padding:12px 16px;background:var(--bg);border-radius:var(--radius-sm);margin-bottom:8px;border-left:4px solid ${e.color}">
            <div style="flex:1">
              <div style="font-weight:600;font-size:14px">${e.title}</div>
              <div style="font-size:12px;color:var(--text2)">${formatDate(e.event_date)}${e.event_time ? ' a las ' + to12h(e.event_time.slice(0,5)) : ''}</div>
            </div>
            <span style="font-size:12px;color:var(--text2)">por ${e.username}</span>
          </div>
        `).join('')}
        <div style="margin-top:24px">
          <div class="section-title">Ultimas notas</div>
          ${state.notes.length === 0 ? '<p style="color:var(--text2)">No hay notas aun</p>' : ''}
          ${state.notes.slice(0, 3).map(n => `
            <div style="padding:12px 16px;background:var(--bg);border-radius:var(--radius-sm);margin-bottom:8px;border-left:4px solid ${n.color}">
              <div style="font-weight:600;font-size:14px">${n.title}</div>
              <div style="font-size:12px;color:var(--text2);margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${n.content || ''}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  // CALENDAR VIEW
  function renderCalendar() {
    const { month, year, events } = state.calendar;
    const monthNames = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
    const dayNames = ['Lun','Mar','Mie','Jue','Vie','Sab','Dom'];

    const firstDay = new Date(year, month - 1, 1);
    let startDay = firstDay.getDay() - 1;
    if (startDay < 0) startDay = 6;

    const daysInMonth = new Date(year, month, 0).getDate();
    const daysInPrevMonth = new Date(year, month - 1, 0).getDate();
    const today = new Date();
    const isCurrentMonth = today.getMonth() + 1 === month && today.getFullYear() === year;

    let days = [];
    for (let i = startDay - 1; i >= 0; i--) {
      days.push({ day: daysInPrevMonth - i, otherMonth: true, date: '' });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
      const isToday = isCurrentMonth && today.getDate() === d;
      days.push({ day: d, otherMonth: false, date: dateStr, isToday });
    }
    const remaining = 42 - days.length;
    for (let d = 1; d <= remaining; d++) {
      days.push({ day: d, otherMonth: true, date: '' });
    }

    app().innerHTML = `
      ${renderSidebar()}
      <div class="main-content">
        <div class="page-header">
          <div>
            <h1>📅 Calendario</h1>
            <p>${state.currentGroup.name}</p>
          </div>
          <button class="btn btn-primary" onclick="window._showAddEvent()">+ Nuevo Evento</button>
        </div>
        ${renderGroupNav()}
        <div class="calendar-container">
          <div class="calendar-header">
            <button class="btn btn-ghost" onclick="window._prevMonth()">◀</button>
            <h2>${monthNames[month - 1]} ${year}</h2>
            <button class="btn btn-ghost" onclick="window._nextMonth()">▶</button>
          </div>
          <div class="calendar-grid">
            ${dayNames.map(d => `<div class="calendar-day-header">${d}</div>`).join('')}
            ${days.map(d => {
              const dayEvents = events.filter(e => e.event_date === d.date);
              return `
                <div class="calendar-day ${d.otherMonth ? 'other-month' : ''} ${d.isToday ? 'today' : ''}" onclick="${d.date ? `window._showAddEvent('${d.date}')` : ''}">
                  <div class="day-number">${d.day}</div>
                  ${dayEvents.map(e => `
                    <div class="calendar-event" style="background:${e.color}" title="${e.title}${e.event_time ? ' - ' + to12h(e.event_time.slice(0,5)) : ''}" onclick="event.stopPropagation();if(confirm('Eliminar: ${e.title}?'))window._deleteEvent(${e.id})">${e.title}${e.event_time ? ' ' + to12h(e.event_time.slice(0,5)) : ''}</div>
                  `).join('')}
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  // NOTES VIEW
  function renderNotes() {
    app().innerHTML = `
      ${renderSidebar()}
      <div class="main-content">
        <div class="page-header">
          <div>
            <h1>📝 Notas</h1>
            <p>${state.currentGroup.name}</p>
          </div>
          <button class="btn btn-primary" onclick="window._showAddNote()">+ Nueva Nota</button>
        </div>
        ${renderGroupNav()}
        ${state.notes.length === 0 ? `
          <div class="empty-state">
            <div class="empty-icon">📝</div>
            <h3>No hay notas aun</h3>
            <p>Crea la primera nota para el grupo</p>
            <button class="btn btn-primary" onclick="window._showAddNote()">Crear Nota</button>
          </div>
        ` : `
          <div class="notes-grid">
            ${state.notes.map(n => `
              <div class="note-card ${n.is_pinned ? 'pinned' : ''}" style="border-top-color:${n.color}">
                <div class="note-header">
                  <h3>${n.is_pinned ? '📌 ' : ''}${n.title}</h3>
                  <div class="note-actions">
                    <button title="${n.is_pinned ? 'Desfijar' : 'Fijar'}" onclick="window._pinNote(${n.id}, ${n.is_pinned})">${n.is_pinned ? '📌' : '📍'}</button>
                    <button title="Eliminar" onclick="window._deleteNote(${n.id})" style="color:var(--danger)">🗑</button>
                  </div>
                </div>
                <div class="note-content">${n.content || ''}</div>
                <div class="note-footer">
                  <div class="note-author">
                    <div class="user-avatar" style="background:${n.avatar_color};width:22px;height:22px;font-size:10px">${getInitials(n.username)}</div>
                    ${n.username}
                  </div>
                  <span>${formatDate(n.created_at)}</span>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    `;
  }

  // MEMBERS VIEW
  function renderMembers() {
    app().innerHTML = `
      ${renderSidebar()}
      <div class="main-content">
        <div class="page-header">
          <div>
            <h1>👥 Miembros</h1>
            <p>${state.currentGroup.name}</p>
          </div>
          <div style="display:flex;gap:8px">
            <button class="btn btn-outline" onclick="window._viewSchedule(${state.user.id},'${state.user.display_name || state.user.username}')">📋 Mi Horario</button>
            <button class="btn btn-outline" onclick="window._showInviteCode()">🔗 Invitar</button>
          </div>
        </div>
        ${renderGroupNav()}
        <div class="members-list">
          ${state.members.map(m => `
            <div class="member-item">
              <div class="user-avatar" style="background:${m.avatar_color}">${getInitials(m.display_name || m.username)}</div>
              <div class="member-info">
                <div class="name">${m.display_name || m.username}</div>
                <div class="role">@${m.username} · Se unio ${formatDate(m.joined_at)}</div>
              </div>
              <button class="btn btn-outline btn-sm" onclick="window._viewSchedule(${m.id},'${(m.display_name || m.username).replace(/'/g,"\\'")}')">📋 Ver Horario</button>
              <span class="role-badge ${m.role}">${m.role}</span>
            </div>
          `).join('')}
        </div>
        <div style="margin-top:24px">
          <div class="invite-box">
            <p style="color:var(--text2);margin-bottom:8px;font-size:13px">Comparte este codigo</p>
            <div class="invite-code">${state.currentGroup.invite_code}</div>
            <button class="btn btn-outline btn-sm copy-btn" onclick="navigator.clipboard.writeText('${state.currentGroup.invite_code}');toast('Copiado!')">Copiar codigo</button>
          </div>
        </div>
      </div>
    `;
  }

  // INIT
  async function init() {
    if (state.token) {
      try {
        state.user = await api('/api/auth/me');
        await loadGroups();
        renderApp();
      } catch {
        localStorage.removeItem('token');
        state.token = null;
        renderAuth();
      }
    } else {
      renderAuth();
    }
  }

  init();
})();
