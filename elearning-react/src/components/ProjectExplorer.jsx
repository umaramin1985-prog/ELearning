import React, { useState, useMemo, useCallback } from 'react';
import './ProjectExplorer.css';

const formatSize = (bytes) => {
    if (!bytes || isNaN(bytes)) return '0 KB';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString()} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

const FILE_TYPES = {
    xlsx: { icon: 'fa-solid fa-file-excel', color: '#16a34a', label: 'Microsoft Excel Worksheet' },
    xls: { icon: 'fa-solid fa-file-excel', color: '#16a34a', label: 'Microsoft Excel 97-2003 Worksheet' },
    xlsm: { icon: 'fa-solid fa-file-excel', color: '#16a34a', label: 'Microsoft Excel Macro-Enabled Worksheet' },
    csv: { icon: 'fa-solid fa-file-csv', color: '#16a34a', label: 'CSV File' },
    pbix: { icon: 'fa-solid fa-chart-column', color: '#eab308', label: 'Power BI Report (PBIX)' },
    pbit: { icon: 'fa-solid fa-chart-column', color: '#eab308', label: 'Power BI Template (PBIT)' },
    accdb: { icon: 'fa-solid fa-database', color: '#be123c', label: 'Microsoft Access Database' },
    mdb: { icon: 'fa-solid fa-database', color: '#be123c', label: 'Microsoft Access Database' },
    pdf: { icon: 'fa-solid fa-file-pdf', color: '#dc2626', label: 'PDF Document' },
    docx: { icon: 'fa-solid fa-file-word', color: '#2563eb', label: 'Microsoft Word Document' },
    doc: { icon: 'fa-solid fa-file-word', color: '#2563eb', label: 'Microsoft Word 97-2003 Document' },
    pptx: { icon: 'fa-solid fa-file-powerpoint', color: '#ea580c', label: 'Microsoft PowerPoint Presentation' },
    zip: { icon: 'fa-solid fa-file-zipper', color: '#7c3aed', label: 'Compressed (zipped) Folder' },
    rar: { icon: 'fa-solid fa-file-zipper', color: '#7c3aed', label: 'RAR Archive' },
    txt: { icon: 'fa-solid fa-file-lines', color: '#64748b', label: 'Text Document' },
    json: { icon: 'fa-solid fa-file-code', color: '#64748b', label: 'JSON File' },
    sql: { icon: 'fa-solid fa-file-code', color: '#0891b2', label: 'SQL Script' },
    png: { icon: 'fa-solid fa-file-image', color: '#0d9488', label: 'PNG Image' },
    jpg: { icon: 'fa-solid fa-file-image', color: '#0d9488', label: 'JPEG Image' },
    jpeg: { icon: 'fa-solid fa-file-image', color: '#0d9488', label: 'JPEG Image' },
    webp: { icon: 'fa-solid fa-file-image', color: '#0d9488', label: 'WebP Image' },
    mp4: { icon: 'fa-solid fa-file-video', color: '#db2777', label: 'MP4 Video' }
};

const getFileType = (fileName) => {
    const ext = (fileName.includes('.') ? fileName.split('.').pop() : '').toLowerCase();
    return FILE_TYPES[ext] || { icon: 'fa-solid fa-file', color: '#64748b', label: ext ? `${ext.toUpperCase()} File` : 'File' };
};

const getLinkType = (link) => {
    const host = (() => {
        try {
            return new URL(link.url).hostname.toLowerCase();
        } catch {
            return '';
        }
    })();
    const ext = (link.name.includes('.') ? link.name.split('.').pop() : '').toLowerCase();
    const knownFile = FILE_TYPES[ext];

    if (host.endsWith('drive.google.com') || host.endsWith('docs.google.com')) {
        return {
            icon: knownFile ? knownFile.icon : 'fa-brands fa-google-drive',
            color: knownFile ? knownFile.color : '#1a73e8',
            label: 'Google Drive file',
            badge: 'fa-brands fa-google-drive'
        };
    }
    if (host.includes('onedrive') || host.includes('sharepoint') || host.endsWith('1drv.ms')) {
        return {
            icon: knownFile ? knownFile.icon : 'fa-solid fa-cloud',
            color: knownFile ? knownFile.color : '#0078d4',
            label: 'OneDrive file',
            badge: 'fa-solid fa-cloud'
        };
    }
    return {
        icon: knownFile ? knownFile.icon : 'fa-solid fa-link',
        color: knownFile ? knownFile.color : 'var(--primary-color)',
        label: 'Internet Shortcut',
        badge: 'fa-solid fa-arrow-up-right-from-square'
    };
};

const toFileUrl = (segments) => `/docs/Projects/${segments.map(encodeURIComponent).join('/')}`;
const displayName = (name) => name.trim();

const getNodeAtPath = (root, pathNames) => {
    let node = root;
    for (const name of pathNames) {
        const next = node?.children?.find(c => c.type === 'folder' && c.name === name);
        if (!next) return null;
        node = next;
    }
    return node;
};

const collectAllFolderKeys = (node, pathNames = [], acc = new Set()) => {
    acc.add(pathNames.join('/'));
    node.children.forEach(child => {
        if (child.type === 'folder') collectAllFolderKeys(child, [...pathNames, child.name], acc);
    });
    return acc;
};

const collectFiles = (node, pathNames = [], acc = []) => {
    node.children.forEach(child => {
        if (child.type === 'folder') collectFiles(child, [...pathNames, child.name], acc);
        else acc.push({ file: child, location: pathNames });
    });
    return acc;
};

// A file row: downloads local files, opens shortcut links (Google Drive, etc.) in a new tab
const FileRow = ({ item, isSelected, onFocus, locationLabel }) => {
    const isLink = item.type === 'link';
    const type = isLink ? getLinkType(item) : getFileType(item.name);
    const linkProps = isLink
        ? { href: item.url, target: '_blank', rel: 'noopener noreferrer', title: `Open ${item.name} (${type.label})` }
        : { href: toFileUrl(item.segments), download: item.name, title: `Download ${item.name}` };

    return (
        <a {...linkProps} className={`pe-row ${isSelected ? 'selected' : ''}`} onFocus={onFocus}>
            <span className="pe-name-cell">
                <span className="pe-file-icon">
                    <i className={type.icon} style={{ color: type.color }} aria-hidden="true"></i>
                    {isLink && (
                        <span className="pe-shortcut-badge" aria-hidden="true">
                            <i className="fa-solid fa-arrow-turn-up"></i>
                        </span>
                    )}
                </span>
                {locationLabel ? (
                    <span className="pe-name-stack">
                        <span className="pe-name-text">{item.name}</span>
                        <span className="pe-location-text">{locationLabel}</span>
                    </span>
                ) : (
                    <span className="pe-name-text">{item.name}</span>
                )}
            </span>
            <span className="pe-col-type">
                {isLink && type.badge && <i className={`${type.badge} pe-type-badge`} aria-hidden="true"></i>}
                {type.label}
            </span>
            <span className="pe-col-size">
                {isLink ? <span className="pe-muted">Open link</span> : formatSize(item.size)}
                <i className={`fa-solid ${isLink ? 'fa-arrow-up-right-from-square' : 'fa-download'} pe-row-download`} aria-hidden="true"></i>
            </span>
        </a>
    );
};

const ProjectExplorer = ({ tree }) => {
    const [currentPath, setCurrentPath] = useState([]);
    const [history, setHistory] = useState({ stack: [[]], index: 0 });
    const [expanded, setExpanded] = useState(() => (tree ? collectAllFolderKeys(tree) : new Set()));
    const [selectedName, setSelectedName] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');

    const rootLabel = 'Projects';
    const currentNode = useMemo(() => getNodeAtPath(tree, currentPath) || tree, [tree, currentPath]);

    const navigateTo = useCallback((pathNames) => {
        setCurrentPath(pathNames);
        setSelectedName(null);
        setSearchQuery('');
        setHistory(prev => {
            const trimmed = prev.stack.slice(0, prev.index + 1);
            const last = trimmed[trimmed.length - 1];
            if (last && last.join('/') === pathNames.join('/')) return prev;
            return { stack: [...trimmed, pathNames], index: trimmed.length };
        });
        setExpanded(prev => {
            const next = new Set(prev);
            for (let i = 0; i <= pathNames.length; i++) next.add(pathNames.slice(0, i).join('/'));
            return next;
        });
    }, []);

    const goHistory = (delta) => {
        const newIndex = history.index + delta;
        if (newIndex < 0 || newIndex >= history.stack.length) return;
        setHistory(prev => ({ ...prev, index: newIndex }));
        setCurrentPath(history.stack[newIndex]);
        setSelectedName(null);
        setSearchQuery('');
    };

    const toggleExpanded = (key) => {
        setExpanded(prev => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    };

    const searchResults = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q || !currentNode) return null;
        return collectFiles(currentNode, currentPath).filter(({ file }) => file.name.toLowerCase().includes(q));
    }, [searchQuery, currentNode, currentPath]);

    if (!tree || !currentNode) return null;

    const renderTreeNode = (node, pathNames, depth) => {
        const key = pathNames.join('/');
        const isOpen = expanded.has(key);
        const isCurrent = key === currentPath.join('/');
        const subFolders = node.children.filter(c => c.type === 'folder');
        const label = displayName(node.name);

        return (
            <li key={key || '__root__'} role="treeitem" aria-expanded={subFolders.length > 0 ? isOpen : undefined} aria-selected={isCurrent}>
                <div
                    className={`pe-tree-row ${isCurrent ? 'current' : ''}`}
                    style={{ paddingLeft: `${0.4 + depth * 0.95}rem` }}
                >
                    {subFolders.length > 0 ? (
                        <button
                            type="button"
                            className="pe-tree-toggle"
                            onClick={() => toggleExpanded(key)}
                            aria-label={isOpen ? `Collapse ${label}` : `Expand ${label}`}
                        >
                            <i className={`fa-solid fa-chevron-${isOpen ? 'down' : 'right'}`}></i>
                        </button>
                    ) : (
                        <span className="pe-tree-toggle-spacer" aria-hidden="true"></span>
                    )}
                    <button type="button" className="pe-tree-label" onClick={() => navigateTo(pathNames)} title={label}>
                        <i className={`fa-solid ${isOpen && subFolders.length > 0 ? 'fa-folder-open' : 'fa-folder'} pe-folder-icon`}></i>
                        <span>{label}</span>
                    </button>
                </div>
                {isOpen && subFolders.length > 0 && (
                    <ul role="group">
                        {subFolders.map(child => renderTreeNode(child, [...pathNames, child.name], depth + 1))}
                    </ul>
                )}
            </li>
        );
    };

    const breadcrumbParts = currentPath.length === 0
        ? [{ label: rootLabel, path: [] }]
        : currentPath.map((name, idx) => ({
            label: displayName(name),
            path: currentPath.slice(0, idx + 1)
        }));

    const listItems = currentNode.children;
    const currentFolderLabel = currentPath.length === 0 ? rootLabel : displayName(currentPath[currentPath.length - 1]);
    const topLevelFolders = tree.children.filter(c => c.type === 'folder');

    return (
        <div className="project-explorer">
            <div className="pe-titlebar">
                <div className="pe-title">
                    <i className="fa-solid fa-diagram-project" aria-hidden="true"></i>
                    <div>
                        <h4>Capstone Projects</h4>
                        <p>Complete these hands-on projects after finishing the module. Click a folder to open it, a file to download it, or a link to open it in a new tab.</p>
                    </div>
                </div>
                <span className="pe-total-badge">
                    {tree.fileCount} {tree.fileCount === 1 ? 'File' : 'Files'} &bull; {formatSize(tree.totalSize)}
                </span>
            </div>

            <div className="pe-toolbar">
                <div className="pe-nav-buttons">
                    <button type="button" onClick={() => goHistory(-1)} disabled={history.index === 0} title="Back" aria-label="Back">
                        <i className="fa-solid fa-arrow-left"></i>
                    </button>
                    <button type="button" onClick={() => goHistory(1)} disabled={history.index >= history.stack.length - 1} title="Forward" aria-label="Forward">
                        <i className="fa-solid fa-arrow-right"></i>
                    </button>
                    <button type="button" onClick={() => navigateTo(currentPath.slice(0, -1))} disabled={currentPath.length === 0} title="Up one level" aria-label="Up one level">
                        <i className="fa-solid fa-arrow-up"></i>
                    </button>
                </div>

                <nav className="pe-address-bar" aria-label="Folder path">
                    <button
                        type="button"
                        className="pe-crumb"
                        onClick={() => navigateTo([])}
                        title="Back to root folders"
                        aria-label="Back to root folders"
                        style={{ padding: '0.15rem 0.25rem' }}
                    >
                        <i className="fa-solid fa-folder pe-folder-icon" aria-hidden="true"></i>
                    </button>
                    {breadcrumbParts.map((part, idx) => (
                        <React.Fragment key={part.path.join('/') || '__root__'}>
                            {idx > 0 && <i className="fa-solid fa-chevron-right pe-crumb-sep" aria-hidden="true"></i>}
                            <button
                                type="button"
                                className={`pe-crumb ${idx === breadcrumbParts.length - 1 ? 'active' : ''}`}
                                onClick={() => navigateTo(part.path)}
                            >
                                {part.label}
                            </button>
                        </React.Fragment>
                    ))}
                </nav>

                <div className="pe-search">
                    <i className="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={`Search ${currentFolderLabel}`}
                        aria-label={`Search files in ${currentFolderLabel}`}
                    />
                    {searchQuery && (
                        <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search">&times;</button>
                    )}
                </div>
            </div>

            <div className="pe-body">
                {topLevelFolders.length > 0 && (
                    <aside className="pe-nav-pane" aria-label="Folder tree" data-lenis-prevent>
                        <ul role="tree" className="pe-tree">
                            {topLevelFolders.map(child => renderTreeNode(child, [child.name], 0))}
                        </ul>
                    </aside>
                )}

                <div className="pe-content-pane" data-lenis-prevent>
                    <div className="pe-list-header" role="row">
                        <span role="columnheader">Name</span>
                        <span role="columnheader" className="pe-col-type">Type</span>
                        <span role="columnheader" className="pe-col-size">Size</span>
                    </div>

                    {searchResults ? (
                        searchResults.length === 0 ? (
                            <div className="pe-empty">No files match &ldquo;{searchQuery.trim()}&rdquo; in this folder.</div>
                        ) : (
                            searchResults.map(({ file, location }) => (
                                <FileRow
                                    key={file.segments.join('/')}
                                    item={file}
                                    isSelected={false}
                                    locationLabel={[rootLabel, ...location.map(displayName)].join(' › ')}
                                />
                            ))
                        )
                    ) : listItems.length === 0 ? (
                        <div className="pe-empty">This folder is empty.</div>
                    ) : (
                        listItems.map(item => {
                            const isSelected = selectedName === item.name;
                            if (item.type === 'folder') {
                                return (
                                    <button
                                        key={`d:${item.name}`}
                                        type="button"
                                        className={`pe-row ${isSelected ? 'selected' : ''}`}
                                        onClick={() => navigateTo([...currentPath, item.name])}
                                        onFocus={() => setSelectedName(item.name)}
                                        title={`Open ${displayName(item.name)}`}
                                    >
                                        <span className="pe-name-cell">
                                            <i className="fa-solid fa-folder pe-folder-icon" aria-hidden="true"></i>
                                            <span className="pe-name-text">{displayName(item.name)}</span>
                                        </span>
                                        <span className="pe-col-type">File folder</span>
                                        <span className="pe-col-size pe-muted">
                                            {item.fileCount} {item.fileCount === 1 ? 'item' : 'items'}
                                        </span>
                                    </button>
                                );
                            }
                            return (
                                <FileRow
                                    key={`f:${item.name}`}
                                    item={item}
                                    isSelected={isSelected}
                                    onFocus={() => setSelectedName(item.name)}
                                />
                            );
                        })
                    )}
                </div>
            </div>

            <div className="pe-statusbar">
                <span>
                    {searchResults
                        ? `${searchResults.length} ${searchResults.length === 1 ? 'result' : 'results'}`
                        : `${listItems.length} ${listItems.length === 1 ? 'item' : 'items'}`}
                </span>
                <span>{currentNode.fileCount} {currentNode.fileCount === 1 ? 'file' : 'files'} in this folder &bull; {formatSize(currentNode.totalSize)}</span>
            </div>
        </div>
    );
};

export default ProjectExplorer;
