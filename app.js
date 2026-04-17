document.addEventListener('DOMContentLoaded', () => {
    const btnOn = document.getElementById('btn-on');
    const btnOff = document.getElementById('btn-off');
    const statusText = document.getElementById('plug-status');
    const ip = '10.0.0.117';

    // UI Elements for Schedule
    const scheduleList = document.getElementById('schedule-list');
    const btnAdd = document.getElementById('btn-show-add');
    const modal = document.getElementById('add-schedule-modal');
    const btnCancel = document.getElementById('btn-cancel-schedule');
    const btnSave = document.getElementById('btn-save-schedule');
    const inputTime = document.getElementById('schedule-time');
    const selectAction = document.getElementById('schedule-action');

    // Register Service Worker
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js')
            .catch(err => console.error('SW Failed:', err));
    }

    const sendCommand = (turnOn) => {
        statusText.textContent = turnOn ? 'Sending ON...' : 'Sending OFF...';
        
        // Blindly fire request
        fetch(`http://${ip}/rpc/Switch.Set?id=0&on=${turnOn}`, {
            method: 'GET',
            mode: 'no-cors'
        }).then(() => {
            statusText.textContent = turnOn ? 'Plug is ON' : 'Plug is OFF';
        }).catch(err => {
            console.error('Failed to reach device:', err);
            statusText.textContent = 'Network Error';
        });
    };

    btnOn.addEventListener('click', () => sendCommand(true));
    btnOff.addEventListener('click', () => sendCommand(false));

    // ---- SCHEDULING LOGIC ----

    const loadSchedules = async () => {
        try {
            // Attempt to load. This may be blocked by CORS natively.
            const res = await fetch(`http://${ip}/rpc/Schedule.List`);
            const data = await res.json();
            
            scheduleList.innerHTML = '';
            
            if (!data || !data.jobs || data.jobs.length === 0) {
                scheduleList.innerHTML = '<p class="empty-state">No active schedules.</p>';
                return;
            }

            data.jobs.forEach(job => {
                const actionText = job.calls[0].params.on ? 'Turn ON' : 'Turn OFF';
                scheduleList.innerHTML += `
                    <div class="schedule-item">
                        <div class="schedule-item-info">
                            <strong>${job.timespec}</strong>
                            <span>- Autotrigger ${actionText}</span>
                        </div>
                    </div>
                `;
            });
        } catch (err) {
            console.warn('CORS blocked reading schedules or device is unreachable.', err);
            scheduleList.innerHTML = `
                <div class="empty-state">
                    <strong>Browser Security Block (CORS)</strong><br>
                    <span style="font-size: 0.8rem; opacity: 0.8;">
                    Cannot display active schedules here natively. However, you can still securely push new automations using the Add button!
                    </span>
                </div>`;
        }
    };

    // Modal UI logic
    btnAdd.addEventListener('click', () => modal.classList.remove('hidden'));
    btnCancel.addEventListener('click', () => {
        modal.classList.add('hidden');
        inputTime.value = '';
    });

    // Save/Push Schedule logic
    btnSave.addEventListener('click', () => {
        const timeVal = inputTime.value;
        const actionOn = selectAction.value === 'true';

        if (!timeVal) {
            alert('Please select a time first.');
            return;
        }

        const [hours, minutes] = timeVal.split(':');
        
        // Shelly Gen2 Cron format: "0 30 14 * * *" (Second Minute Hour Day Month DayOfWeek)
        // Set to fire every day at that hour/min combination.
        const timespecParam = encodeURIComponent(`0 ${minutes} ${hours} * * *`);
        
        // Structure the calls object exactly how Shelly accepts via query string
        const callsParam = encodeURIComponent(JSON.stringify([{
            method: "Switch.Set",
            params: { id: 0, on: actionOn }
        }]));

        const createUrl = `http://${ip}/rpc/Schedule.Create?enable=true&timespec=${timespecParam}&calls=${callsParam}`;

        btnSave.textContent = 'Saving...';

        // Fire via GET no-cors to seamlessly bypass CORS!
        fetch(createUrl, {
            method: 'GET',
            mode: 'no-cors'
        }).then(() => {
            alert(`Sweet! The automation to Turn ${actionOn ? 'ON' : 'OFF'} at ${timeVal} was pushed straight to the device!`);
            modal.classList.add('hidden');
            btnSave.textContent = 'Save Timer';
            inputTime.value = '';
            // Attempt to reload (expect visual block, but device updated)
            setTimeout(loadSchedules, 1000);
        }).catch(err => {
            alert('Failed to send schedule to network.');
            btnSave.textContent = 'Save Timer';
        });
    });

    // Initial load
    loadSchedules();
});
