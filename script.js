/* ============================================================
   script.js – StudyFlow To-Do List with Supabase
   ============================================================ */

/* ── 1. SUPABASE SETUP ─────────────────────────────────────── */
const SUPABASE_URL = 'https://vajqvkznqpeuronkhgzv.supabase.co';
const SUPABASE_KEY = 'sb_publishable_E8GTQzgSl1b2FX1AIJ6D9A_v2UHm6x3';

const { createClient } = supabase;
const db = createClient(SUPABASE_URL, SUPABASE_KEY);

/* ── 2. GET REFERENCES TO HTML ELEMENTS ────────────────────── */
const taskTitleInput    = document.getElementById('taskTitle');
const taskDescInput     = document.getElementById('taskDesc');
const taskDeadlineInput = document.getElementById('taskDeadline');
const taskPriorityInput = document.getElementById('taskPriority');
const addTaskBtn        = document.getElementById('addTaskBtn');
const cancelEditBtn     = document.getElementById('cancelEditBtn');
const taskList          = document.getElementById('taskList');
const emptyState        = document.getElementById('emptyState');
const searchBox         = document.getElementById('searchBox');
const filterDropdown    = document.getElementById('filterDropdown');
const formTitle         = document.getElementById('formTitle');
const totalCount        = document.getElementById('totalCount');
const completedCount    = document.getElementById('completedCount');
const pendingCount      = document.getElementById('pendingCount');
const percentCount      = document.getElementById('percentCount');
const progressBar       = document.getElementById('progressBar');
const taskCountLabel    = document.getElementById('taskCountLabel');
const syncStatus        = document.getElementById('syncStatus');

/* ── 3. APP STATE ──────────────────────────────────────────── */
let tasks     = [];
let editingId = null;

/* ── 4. SYNC STATUS HELPERS ────────────────────────────────── */
function setSyncStatus(state) {
  const states = {
    connected:  { text: '🟢 Synced',      color: '#28a745' },
    saving:     { text: '⏳ Saving…',     color: '#fd7e14' },
    loading:    { text: '⏳ Loading…',    color: '#fd7e14' },
    error:      { text: '🔴 Sync Error',  color: '#dc3545' },
    connecting: { text: '⏳ Connecting…', color: '#6c757d' },
  };
  const s = states[state] || states.connecting;
  syncStatus.textContent   = s.text;
  syncStatus.style.color   = s.color;
}

/* ── 5. LOAD TASKS FROM SUPABASE ───────────────────────────── */
async function loadFromSupabase() {
  setSyncStatus('loading');
  try {
    const { data, error } = await db
      .from('tasks')
      .select('*')
      .order('created_at', { ascending: true });

    if (error) throw error;

    // Map Supabase column names (snake_case) → app property names (camelCase)
    tasks = (data || []).map(row => ({
      id:        row.id,
      title:     row.title,
      desc:      row.description || '',
      deadline:  row.deadline    || '',
      priority:  row.priority    || 'Low',
      completed: row.completed   || false,
      createdAt: row.created_at,
    }));

    setSyncStatus('connected');
  } catch (err) {
    console.error('Load error:', err);
    setSyncStatus('error');
    // Fallback to localStorage if Supabase fails
    const saved = localStorage.getItem('studyflow_tasks');
    tasks = saved ? JSON.parse(saved) : [];
  }

  renderTasks();
  updateDashboard();
}

/* ── 6. GET DEADLINE STATUS ────────────────────────────────── */
function getDeadlineStatus(deadline) {
  if (!deadline) return null;

  const deadlineDate = new Date(deadline);
  const today        = new Date();
  today.setHours(0, 0, 0, 0);
  deadlineDate.setHours(0, 0, 0, 0);

  const diff = (deadlineDate - today) / (1000 * 60 * 60 * 24);

  if (diff < 0)   return 'Overdue';
  if (diff === 0) return 'Due Today';
  if (diff === 1) return 'Due Tomorrow';
  return 'Upcoming';
}

/* ── 7. SORT TASKS ─────────────────────────────────────────── */
function sortTasks(taskArray) {
  const priorityWeight = { 'High': 1, 'Medium': 2, 'Low': 3 };

  return [...taskArray].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;

    if (priorityWeight[a.priority] !== priorityWeight[b.priority]) {
      return priorityWeight[a.priority] - priorityWeight[b.priority];
    }

    if (a.deadline && b.deadline) {
      return new Date(a.deadline) - new Date(b.deadline);
    }

    return 0;
  });
}

/* ── 8. FILTER & SEARCH TASKS ──────────────────────────────── */
function getFilteredTasks() {
  const searchText = searchBox.value.toLowerCase().trim();
  const filter     = filterDropdown.value;

  return tasks.filter(task => {
    const matchesSearch = !searchText ||
      task.title.toLowerCase().includes(searchText) ||
      (task.desc && task.desc.toLowerCase().includes(searchText));

    if (!matchesSearch) return false;

    switch (filter) {
      case 'All':       return true;
      case 'Pending':   return !task.completed;
      case 'Completed': return task.completed;
      default:          return true;
    }
  });
}

/* ── 9. RENDER TASKS ───────────────────────────────────────── */
function renderTasks() {
  const filtered = getFilteredTasks();
  const sorted   = sortTasks(filtered);

  taskCountLabel.textContent = `${sorted.length} task${sorted.length !== 1 ? 's' : ''}`;

  if (sorted.length === 0) {
    taskList.innerHTML = '';
    taskList.appendChild(emptyState);
    emptyState.classList.remove('hidden');
    return;
  }

  emptyState.classList.add('hidden');

  taskList.innerHTML = sorted.map(task => {
    const status      = getDeadlineStatus(task.deadline);
    const statusClass = status ? status.replace(' ', '') : '';
    const statusTag   = status ? `<span class="tag tag-${statusClass}">${status}</span>` : '';

    const deadlineDisplay = task.deadline
      ? new Date(task.deadline + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
      : '';

    const completeIcon  = task.completed ? '↩️' : '✅';
    const completeTitle = task.completed ? 'Mark as Pending' : 'Mark as Complete';

    return `
      <div class="task-card priority-${task.priority} ${task.completed ? 'completed' : ''}" data-id="${task.id}">
        <div class="card-top">
          <span class="task-title">${escapeHtml(task.title)}</span>
          <div class="task-actions">
            <button class="action-btn btn-complete" onclick="toggleComplete('${task.id}')" title="${completeTitle}">${completeIcon}</button>
            <button class="action-btn btn-edit"     onclick="startEdit('${task.id}')"       title="Edit Task">✏️</button>
            <button class="action-btn btn-delete"   onclick="deleteTask('${task.id}')"      title="Delete Task">🗑️</button>
          </div>
        </div>

        ${task.desc ? `<p class="task-desc">${escapeHtml(task.desc)}</p>` : ''}

        <div class="card-tags">
          <span class="tag tag-${task.priority}">${task.priority} Priority</span>
          ${statusTag}
          ${deadlineDisplay ? `<span class="deadline-text">📅 ${deadlineDisplay}</span>` : ''}
        </div>
      </div>
    `;
  }).join('');

  updateDashboard();
}

/* ── 10. UPDATE DASHBOARD ──────────────────────────────────── */
function updateDashboard() {
  const total     = tasks.length;
  const completed = tasks.filter(t => t.completed).length;
  const pending   = total - completed;
  const percent   = total > 0 ? Math.round((completed / total) * 100) : 0;

  totalCount.textContent     = total;
  completedCount.textContent = completed;
  pendingCount.textContent   = pending;
  percentCount.textContent   = percent + '%';
  progressBar.style.width    = percent + '%';
}

/* ── 11. ADD OR UPDATE TASK ────────────────────────────────── */
async function handleAddTask() {
  const title    = taskTitleInput.value.trim();
  const desc     = taskDescInput.value.trim();
  const deadline = taskDeadlineInput.value;
  const priority = taskPriorityInput.value;

  if (!title) {
    taskTitleInput.style.borderColor = '#ef4444';
    taskTitleInput.focus();
    setTimeout(() => taskTitleInput.style.borderColor = '', 2000);
    alert('Please enter a task title.');
    return;
  }

  setSyncStatus('saving');

  try {
    if (editingId) {
      // ── UPDATE in Supabase ──
      const { error } = await db
        .from('tasks')
        .update({
          title,
          description: desc,
          deadline:    deadline || null,
          priority,
        })
        .eq('id', editingId);

      if (error) throw error;

      // Update local state
      const index = tasks.findIndex(t => t.id === editingId);
      if (index !== -1) {
        tasks[index] = { ...tasks[index], title, desc, deadline, priority };
      }

      editingId = null;
      formTitle.textContent  = 'Add New Task';
      addTaskBtn.textContent = 'Add Task';
      cancelEditBtn.classList.add('hidden');

    } else {
      // ── INSERT into Supabase ──
      const { data, error } = await db
        .from('tasks')
        .insert({
          title,
          description: desc,
          deadline:    deadline || null,
          priority,
          completed:   false,
        })
        .select()
        .single();

      if (error) throw error;

      // Add to local state using the row returned from Supabase
      tasks.push({
        id:        data.id,
        title:     data.title,
        desc:      data.description || '',
        deadline:  data.deadline    || '',
        priority:  data.priority,
        completed: data.completed,
        createdAt: data.created_at,
      });
    }

    setSyncStatus('connected');
    renderTasks();
    clearForm();

  } catch (err) {
    console.error('Save error:', err);
    setSyncStatus('error');
    alert('Could not save task. Check your Supabase connection.');
  }
}

/* ── 12. CLEAR FORM ────────────────────────────────────────── */
function clearForm() {
  taskTitleInput.value    = '';
  taskDescInput.value     = '';
  taskDeadlineInput.value = '';
  taskPriorityInput.value = 'Low';
}

/* ── 13. DELETE TASK ───────────────────────────────────────── */
async function deleteTask(id) {
  const confirmed = confirm('Are you sure you want to delete this task?');
  if (!confirmed) return;

  setSyncStatus('saving');

  try {
    const { error } = await db
      .from('tasks')
      .delete()
      .eq('id', id);

    if (error) throw error;

    tasks = tasks.filter(task => task.id !== id);
    setSyncStatus('connected');
    renderTasks();

  } catch (err) {
    console.error('Delete error:', err);
    setSyncStatus('error');
    alert('Could not delete task. Check your Supabase connection.');
  }
}

/* ── 14. TOGGLE COMPLETE ───────────────────────────────────── */
async function toggleComplete(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;

  const newCompleted = !task.completed;
  setSyncStatus('saving');

  try {
    const { error } = await db
      .from('tasks')
      .update({ completed: newCompleted })
      .eq('id', id);

    if (error) throw error;

    task.completed = newCompleted;
    setSyncStatus('connected');
    renderTasks();

  } catch (err) {
    console.error('Toggle error:', err);
    setSyncStatus('error');
    alert('Could not update task. Check your Supabase connection.');
  }
}

/* ── 15. EDIT TASK ─────────────────────────────────────────── */
function startEdit(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;

  taskTitleInput.value    = task.title;
  taskDescInput.value     = task.desc;
  taskDeadlineInput.value = task.deadline;
  taskPriorityInput.value = task.priority;

  editingId = id;
  formTitle.textContent  = 'Edit Task';
  addTaskBtn.textContent = 'Update Task';
  cancelEditBtn.classList.remove('hidden');

  taskTitleInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
  taskTitleInput.focus();
}

/* ── 16. CANCEL EDIT ───────────────────────────────────────── */
function cancelEdit() {
  editingId = null;
  formTitle.textContent  = 'Add New Task';
  addTaskBtn.textContent = 'Add Task';
  cancelEditBtn.classList.add('hidden');
  clearForm();
}

/* ── 17. ESCAPE HTML ───────────────────────────────────────── */
function escapeHtml(text) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(text));
  return div.innerHTML;
}

/* ── 18. EVENT LISTENERS ───────────────────────────────────── */
addTaskBtn.addEventListener('click', handleAddTask);
cancelEditBtn.addEventListener('click', cancelEdit);
taskTitleInput.addEventListener('keydown', function(e) {
  if (e.key === 'Enter') handleAddTask();
});
searchBox.addEventListener('input', renderTasks);
filterDropdown.addEventListener('change', renderTasks);

/* ── 19. INITIALIZE ────────────────────────────────────────── */
loadFromSupabase();
