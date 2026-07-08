public with sharing class TestScheduleJobsController {
    
    @AuraEnabled
    public static String scheduleTestJob(String jobName, String cronExp, Id dashboardId) {
        try {
            // Check if job with same name already exists
            List<CronTrigger> existingJobs = [
                SELECT Id, CronJobDetail.Name 
                FROM CronTrigger 
                WHERE CronJobDetail.Name = :jobName 
                AND State IN ('WAITING', 'RUNNING')
                LIMIT 1
            ];
            
            if (!existingJobs.isEmpty()) {
                throw new AuraHandledException('A job with this name already exists. Please use a different dashboard or delete the existing schedule.');
            }
            
            // Validate cron expression
            if (!validateCronExpression(cronExp)) {
                throw new AuraHandledException('Invalid cron expression format.');
            }
            
            // Instantiate your Schedulable class
            TestScheduleJobs scheduledJob = new TestScheduleJobs(dashboardId);

            // Schedule the job
            String jobId = System.schedule(jobName, cronExp, scheduledJob);
            
            return jobId;
        } catch (Exception e) {
            throw new AuraHandledException('Error scheduling job: ' + e.getMessage());
        }
    }
    
    @AuraEnabled
    public static void saveDashboardConfiguration(Map<String, Object> configData) {
        try {
            String dashboardId = (String) configData.get('dashboardId');
            String configId = (String) configData.get('configId');
            
            Dashboard_Configuration__c config;
            
            // Check if this is an update (edit) or new record
            if (String.isNotBlank(configId)) {
                // Update existing record
                config = [
                    SELECT Id 
                    FROM Dashboard_Configuration__c 
                    WHERE Id = :configId 
                    LIMIT 1
                ];
            } else {
                // Check if already scheduled (for new records)
                List<Dashboard_Configuration__c> existing = [
                    SELECT Id 
                    FROM Dashboard_Configuration__c 
                    WHERE Dashboard_Id__c = :dashboardId 
                    AND Status__c = 'Active'
                    LIMIT 1
                ];
                
                if (!existing.isEmpty()) {
                    throw new AuraHandledException('This dashboard is already scheduled. Please edit the existing schedule or delete it first.');
                }
                
                config = new Dashboard_Configuration__c();
            }
            
            config.Dashboard_Id__c = (String) configData.get('dashboardId');
            config.Dashboard_Title__c = (String) configData.get('dashboardTitle');
            config.Dashboard_Developer_Name__c = (String) configData.get('developerName');
            config.Folder__c = (String) configData.get('folderName');
            config.Target__c = (String) configData.get('target');
            config.Connected_App__c = (String) configData.get('connectedApp');
            config.Schedule_Type__c = (String) configData.get('scheduleType');
            config.Cron_Expression__c = (String) configData.get('cronExpression');
            config.Job_Id__c = (String) configData.get('jobId');
            config.Day__c = (String) configData.get('day');
            config.Started__c = Datetime.now();
            config.Status__c = 'Active';
            
            // Calculate next run time based on cron expression
            config.Next_Run__c = calculateNextRun(config.Cron_Expression__c);
            
            upsert config;
            
        } catch (Exception e) {
            throw new AuraHandledException('Error saving configuration: ' + e.getMessage());
        }
    }
    
    @AuraEnabled
    public static void deleteDashboardSchedule(String dashboardId) {
        try {
            // Get the configuration
            List<Dashboard_Configuration__c> configs = [
                SELECT Id, Job_Id__c, Dashboard_Developer_Name__c
                FROM Dashboard_Configuration__c
                WHERE Dashboard_Id__c = :dashboardId
                AND Status__c = 'Active'
                LIMIT 1
            ];
            
            if (configs.isEmpty()) {
                throw new AuraHandledException('Schedule not found.');
            }
            
            Dashboard_Configuration__c config = configs[0];
            
            // Abort the scheduled job
            if (String.isNotBlank(config.Job_Id__c)) {
                try {
                    System.abortJob(config.Job_Id__c);
                } catch (Exception e) {
                    System.debug('Could not abort job: ' + e.getMessage());
                }
            }
            
            // Delete the configuration record
            delete config;
            
        } catch (Exception e) {
            throw new AuraHandledException('Error deleting schedule: ' + e.getMessage());
        }
    }
    
    @AuraEnabled
    public static Map<String, Object> getDashboardScheduleDetails(String dashboardId) {
        try {
            List<Dashboard_Configuration__c> configs = [
                SELECT Id, Dashboard_Id__c, Dashboard_Title__c, Dashboard_Developer_Name__c,
                       Folder__c, Target__c, Connected_App__c, Schedule_Type__c,
                       Cron_Expression__c, Job_Id__c, Day__c
                FROM Dashboard_Configuration__c
                WHERE Dashboard_Id__c = :dashboardId
                AND Status__c = 'Active'
                LIMIT 1
            ];
            
            if (configs.isEmpty()) {
                throw new AuraHandledException('Schedule not found.');
            }
            
            Dashboard_Configuration__c config = configs[0];
            
            Map<String, Object> result = new Map<String, Object>();
            result.put('configId', config.Id);
            result.put('dashboardId', config.Dashboard_Id__c);
            result.put('dashboardTitle', config.Dashboard_Title__c);
            result.put('developerName', config.Dashboard_Developer_Name__c);
            result.put('folderName', config.Folder__c);
            result.put('target', config.Target__c);
            result.put('connectedApp', config.Connected_App__c);
            result.put('scheduleType', config.Schedule_Type__c);
            result.put('cronExpression', config.Cron_Expression__c);
            result.put('jobId', config.Job_Id__c);
            result.put('day', config.Day__c);
            
            return result;
            
        } catch (Exception e) {
            throw new AuraHandledException('Error fetching schedule details: ' + e.getMessage());
        }
    }
    
    @AuraEnabled
    public static void updateDashboardSchedule(String dashboardId, String newCronExp, String scheduleType, String day) {
        try {
            // Get existing configuration
            List<Dashboard_Configuration__c> configs = [
                SELECT Id, Job_Id__c, Dashboard_Developer_Name__c
                FROM Dashboard_Configuration__c
                WHERE Dashboard_Id__c = :dashboardId
                AND Status__c = 'Active'
                LIMIT 1
            ];
            
            if (configs.isEmpty()) {
                throw new AuraHandledException('Schedule not found.');
            }
            
            Dashboard_Configuration__c config = configs[0];
            
            // Abort old job
            if (String.isNotBlank(config.Job_Id__c)) {
                try {
                    System.abortJob(config.Job_Id__c);
                } catch (Exception e) {
                    System.debug('Could not abort old job: ' + e.getMessage());
                }
            }
            
            // Schedule new job
            String jobName = 'Dashboard_' + config.Dashboard_Developer_Name__c + '_Refresh';
            TestScheduleJobs scheduledJob = new TestScheduleJobs(dashboardId);
            String newJobId = System.schedule(jobName, newCronExp, scheduledJob);
            
            // Update configuration
            config.Job_Id__c = newJobId;
            config.Cron_Expression__c = newCronExp;
            config.Schedule_Type__c = scheduleType;
            config.Day__c = day;
            config.Next_Run__c = calculateNextRun(newCronExp);
            config.Started__c = Datetime.now();
            
            update config;
            
        } catch (Exception e) {
            throw new AuraHandledException('Error updating schedule: ' + e.getMessage());
        }
    }
    
    public static Datetime calculateNextRun(String cronExp) {
        if (String.isBlank(cronExp)) {
            return Datetime.now().addHours(1);
        }
        
        try {
            List<String> parts = cronExp.split(' ');
            if (parts.size() < 6) {
                return Datetime.now().addHours(1);
            }
            
            Integer minutes = parts[1] != '*' ? Integer.valueOf(parts[1]) : 0;
            Integer hours = parts[2] != '*' ? Integer.valueOf(parts[2]) : 0;
            
            Datetime now = Datetime.now();
            Datetime nextRun = Datetime.newInstance(
                now.year(), 
                now.month(), 
                now.day(), 
                hours, 
                minutes, 
                0
            );
            
            if (nextRun < now) {
                nextRun = nextRun.addDays(1);
            }
            
            return nextRun;
        } catch (Exception e) {
            System.debug('Error calculating next run: ' + e.getMessage());
            return Datetime.now().addHours(1);
        }
    }
    
    public static Boolean validateCronExpression(String cronExp) {
        if (String.isBlank(cronExp)) {
            return false;
        }
        
        List<String> parts = cronExp.split(' ');
        return parts.size() >= 6;
    }
}