async function loadSummaries() {
    try {
        const result = await chrome.storage.local.get(['savedSummaries']);
        const summaries = result.savedSummaries || [];
        
        const container = document.getElementById('summaries');
        
        if (summaries.length === 0) {
            container.innerHTML = '<div class="empty-state">No saved summaries yet.<br>Use the extension to summarize articles and save them here!</div>';
            return;
        }
        
        container.innerHTML = summaries.map((summary, index) => `
            <div class="summary-item" data-index="${index}">
                <div class="summary-header">
                    <div class="summary-title">${summary.title}</div>
                    <button class="delete-btn" data-index="${index}" title="Delete this summary">🗑️</button>
                </div>
                <div class="summary-meta">
                    📅 ${new Date(summary.date).toLocaleString()} | 
                    🎨 ${summary.style} | 
                    <a href="${summary.url}" target="_blank" class="summary-url">🔗 View Original</a>
                </div>
                <div class="summary-content">${summary.summary}</div>
            </div>
        `).join('');
        
        // Add event listeners for delete buttons
        document.querySelectorAll('.delete-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const index = parseInt(e.target.dataset.index);
                const summary = summaries[index];
                
                if (confirm(`Are you sure you want to delete "${summary.title.slice(0, 50)}${summary.title.length > 50 ? '...' : ''}"?`)) {
                    summaries.splice(index, 1);
                    await chrome.storage.local.set({ savedSummaries: summaries });
                    
                    // Show notification
                    chrome.notifications.create({
                        type: 'basic',
                        iconUrl: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDgiIGhlaWdodD0iNDgiIHZpZXdCb3g9IjAgMCA0OCA0OCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjQ4IiBoZWlnaHQ9IjQ4IiByeD0iOCIgZmlsbD0iI0ZGNEE0NCIvPgo8cGF0aCBkPSJNMjQgMTJMMjggMTZMMjAgMTZMMjQgMTJaIiBmaWxsPSJ3aGl0ZSIvPgo8cGF0aCBkPSJNMjQgMzZMMjAgMzJMMjggMzJMMjQgMzZaIiBmaWxsPSJ3aGl0ZSIvPgo8cGF0aCBkPSJNMTIgMjRMMTYgMjBMMTYgMjhMMTIgMjRaIiBmaWxsPSJ3aGl0ZSIvPgo8cGF0aCBkPSJNMzYgMjRMMzIgMjhMMzIgMjBMMzYgMjRaIiBmaWxsPSJ3aGl0ZSIvPgo8L3N2Zz4K',
                        title: 'Summary Deleted! 🗑️',
                        message: `"${summary.title.slice(0, 50)}${summary.title.length > 50 ? '...' : ''}" has been removed from your folder.`
                    });
                    
                    loadSummaries(); // Reload the list
                }
            });
        });
        
    } catch (e) {
        console.error('Failed to load summaries:', e);
        document.getElementById('summaries').innerHTML = '<div class="empty-state">Error loading summaries.</div>';
    }
}

        document.getElementById('clearAll').addEventListener('click', async () => {
            if (confirm('Are you sure you want to clear all saved summaries?')) {
                await chrome.storage.local.remove(['savedSummaries']);
                
                // Show notification
                chrome.notifications.create({
                    type: 'basic',
                    iconUrl: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDgiIGhlaWdodD0iNDgiIHZpZXdCb3g9IjAgMCA0OCA0OCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjQ4IiBoZWlnaHQ9IjQ4IiByeD0iOCIgZmlsbD0iI0ZGNEE0NCIvPgo8cGF0aCBkPSJNMjQgMTJMMjggMTZMMjAgMTZMMjQgMTJaIiBmaWxsPSJ3aGl0ZSIvPgo8cGF0aCBkPSJNMjQgMzZMMjAgMzJMMjggMzJMMjQgMzZaIiBmaWxsPSJ3aGl0ZSIvPgo8cGF0aCBkPSJNMTIgMjRMMTYgMjBMMTYgMjhMMTIgMjRaIiBmaWxsPSJ3aGl0ZSIvPgo8cGF0aCBkPSJNMzYgMjRMMzIgMjhMMzIgMjBMMzYgMjRaIiBmaWxsPSJ3aGl0ZSIvPgo8L3N2Zz4K',
                    title: 'All Summaries Cleared! 🗑️',
                    message: 'All saved summaries have been removed from your folder.'
                });
                
                loadSummaries();
            }
        });

// Load summaries on page load
loadSummaries();
