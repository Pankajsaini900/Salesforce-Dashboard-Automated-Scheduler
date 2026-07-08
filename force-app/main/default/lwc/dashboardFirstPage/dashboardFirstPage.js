import { LightningElement, track, wire } from 'lwc';
import getDashboards from '@salesforce/apex/DashboardController.getDashboards';
import getConnectedApps from '@salesforce/apex/DashboardController.getConnectedApps';
import deleteDashboardSchedule from '@salesforce/apex/TestScheduleJobsController.deleteDashboardSchedule';
import getDashboardScheduleDetails from '@salesforce/apex/TestScheduleJobsController.getDashboardScheduleDetails';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { refreshApex } from '@salesforce/apex';

export default class DashboardScheduler extends LightningElement {
    @track dashboardOptions = [];
    @track selectedDashboardOptions = [];
    @track unselectedDashboardOptions = [];
    @track connectedAppOptions = [];
    @track isLoadingEdit = false; // NEW: For Edit spinner
    @track loadingDashboardId = null; // NEW: Track which row is loading

    @track targetOptions = [
        { label: 'Current User', value: 'CurrentUser' },
        { label: 'Connected App', value: 'ConnectedApp' }
    ];

    @track dashboardRows = [
        {
            selectedDashboard: '',
            selectedDashboardTitle: '',
            selectedDeveloperName: '',
            selectedDashboardFolder: '',
            selectedTarget: '',
            selectedConnectedApp: '',
            showConnectedAppField: false,
            scheduleDisabled: true
        }
    ];

    @track selectedRowForSchedule;
    wiredDashboardsResult;

    @wire(getDashboards)
    wiredDashboards(result) {
        this.wiredDashboardsResult = result;
        const { error, data } = result;
        
        if (data) {
            let selectedList = data.SELECTED_DASHBOARD || [];
            let unselectedList = data.UNSELECTED_DASHBOARD || [];

            console.log('selected: ' + JSON.stringify(selectedList));
            console.log('unselected: ' + JSON.stringify(unselectedList));

            this.selectedDashboardOptions = selectedList.map(d => ({
                label: d.label,
                value: d.id,
                folderName: d.folderName,
                developerName: d.developerName
            }));

            this.unselectedDashboardOptions = unselectedList;
            this.dashboardOptions = this.selectedDashboardOptions;
        }
        else if (error) {
            console.error('Error fetching dashboards', error);
            this.showToast('Error', 'Failed to load dashboards', 'error');
        }
    }

    @wire(getConnectedApps)
    wiredConnectedApps({ error, data }) {
        if (data) {
            this.connectedAppOptions = data.map(ca => ({
                label: ca.Name,
                value: ca.Id
            }));
        } else if (error) {
            console.error('Error fetching connected apps', error);
        }
    }

    handleDashboardChange(event) {
        const selected = this.dashboardOptions.find(
            d => d.value === event.detail.value
        );

        const row = {
            ...this.dashboardRows[0],
            selectedDashboard: event.detail.value,
            selectedDashboardTitle: selected?.label,
            selectedDashboardFolder: selected?.folderName,
            selectedDeveloperName: selected?.developerName
        };

        this.dashboardRows = [row];
        this.updateRowValidity(row);
    }

    handleTargetChange(event) {
        const value = event.detail.value;

        const row = {
            ...this.dashboardRows[0],
            selectedTarget: value,
            showConnectedAppField: value === 'ConnectedApp',
            selectedConnectedApp: ''
        };

        this.dashboardRows = [row];
        this.updateRowValidity(row);
    }

    handleConnectedAppChange(event) {
        const row = {
            ...this.dashboardRows[0],
            selectedConnectedApp: event.detail.value
        };

        this.dashboardRows = [row];
        this.updateRowValidity(row);
    }

    updateRowValidity(row) {
        if (!row) return;

        const hasDashboard = !!row.selectedDashboard;
        const hasTarget = !!row.selectedTarget;

        if (!hasDashboard || !hasTarget) {
            row.scheduleDisabled = true;
        }
        else if (row.selectedTarget === 'ConnectedApp') {
            row.scheduleDisabled = !row.selectedConnectedApp;
        }
        else {
            row.scheduleDisabled = false;
        }

        this.dashboardRows = [{ ...row }];
    }

    handleScheduleDashboardClick() {
        let selectedRow = { ...this.dashboardRows[0] };

        if (selectedRow.scheduleDisabled) {
            return;
        }

        let childCmp = this.template.querySelector('c-dashboard-schedule-u-i');
        if (childCmp) {
            childCmp.openForNewSchedule(selectedRow);
        }
    }

    async handleEdit(event) {
        const dashboardId = event.currentTarget.dataset.id;
        
        // NEW: Show spinner on the specific row
        this.loadingDashboardId = dashboardId;
        
        try {
            const scheduleDetails = await getDashboardScheduleDetails({ dashboardId: dashboardId });
            
            let childCmp = this.template.querySelector('c-dashboard-schedule-u-i');
            if (childCmp) {
                childCmp.openForEdit(scheduleDetails);
            }
        } catch (error) {
            console.error('Error fetching schedule details:', error);
            this.showToast('Error', error.body?.message || 'Failed to load schedule details', 'error');
        } finally {
            // NEW: Hide spinner
            this.loadingDashboardId = null;
        }
    }

    async handleDelete(event) {
        const dashboardId = event.currentTarget.dataset.id;
        
        if (!confirm('Are you sure you want to delete this schedule?')) {
            return;
        }

        // NEW: Show spinner on the specific row
        this.loadingDashboardId = dashboardId;

        try {
            await deleteDashboardSchedule({ dashboardId: dashboardId });
            
            this.showToast('Success', 'Schedule deleted successfully', 'success');
            
            refreshApex(this.wiredDashboardsResult);
        } catch (error) {
            console.error('Error deleting schedule:', error);
            this.showToast('Error', error.body?.message || 'Failed to delete schedule', 'error');
        } finally {
            // NEW: Hide spinner
            this.loadingDashboardId = null;
        }
    }

    handleScheduledSuccess() {
        refreshApex(this.wiredDashboardsResult);
        
        this.dashboardRows = [
            {
                selectedDashboard: '',
                selectedDashboardTitle: '',
                selectedDeveloperName: '',
                selectedDashboardFolder: '',
                selectedTarget: '',
                selectedConnectedApp: '',
                showConnectedAppField: false,
                scheduleDisabled: true
            }
        ];
    }

    // NEW: Helper to check if specific row is loading
    isRowLoading(dashboardId) {
        return this.loadingDashboardId === dashboardId;
    }

    showToast(title, message, variant) {
        this.dispatchEvent(
            new ShowToastEvent({
                title: title,
                message: message,
                variant: variant
            })
        );
    }
}