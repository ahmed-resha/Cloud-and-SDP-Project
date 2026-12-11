#pragma once

#include <cstdlib>
#include <memory>
#include <mutex>
#include <string>

namespace club_cms {

class AppConfig {
public:
    AppConfig(const AppConfig&) = delete;
    AppConfig& operator=(const AppConfig&) = delete;
    AppConfig(AppConfig&&) = delete;
    AppConfig& operator=(AppConfig&&) = delete;

    static AppConfig& getInstance() {
        std::lock_guard<std::mutex> guard(mutex_);
        if (!instance_) {
            instance_.reset(new AppConfig());
        }
        return *instance_;
    }

    static void resetForTesting() {
        std::lock_guard<std::mutex> guard(mutex_);
        instance_.reset();
    }

    const std::string& cmsEnv() const noexcept { return cmsEnv_; }
    const std::string& storageMode() const noexcept { return storageMode_; }
    const std::string& awsRegion() const noexcept { return awsRegion_; }
    const std::string& snsTopicArn() const noexcept { return snsTopicArn_; }
    const std::string& cloudfrontDistId() const noexcept { return cloudfrontDistId_; }
    const std::string& localAdminEmail() const noexcept { return localAdminEmail_; }
    const std::string& localAdminToken() const noexcept { return localAdminToken_; }

    void setCmsEnv(std::string env) { cmsEnv_ = std::move(env); }
    void setStorageMode(std::string mode) { storageMode_ = std::move(mode); }
    void setSnsTopicArn(std::string arn) { snsTopicArn_ = std::move(arn); }
    void setCloudfrontDistId(std::string id) { cloudfrontDistId_ = std::move(id); }

private:
    AppConfig() {
        cmsEnv_ = readEnv("CMS_ENV", "local");
        storageMode_ = readEnv("CMS_STORAGE_MODE", "local");
        awsRegion_ = readEnv("AWS_REGION", "eu-north-1");
        snsTopicArn_ = readEnv("SNS_TOPIC_ARN", "");
        cloudfrontDistId_ = readEnv("CLOUDFRONT_DISTRIBUTION_ID", "");
        localAdminEmail_ = readEnv("LOCAL_ADMIN_EMAIL", "admin@novaclub.edu");
        localAdminToken_ = readEnv("LOCAL_ADMIN_TOKEN", "dev-admin-token");
    }

    static std::string readEnv(const char* name, const std::string& fallback) {
        const char* val = std::getenv(name);
        return (val && *val) ? std::string(val) : fallback;
    }

    inline static std::unique_ptr<AppConfig> instance_{};
    inline static std::mutex mutex_{};

    std::string cmsEnv_;
    std::string storageMode_;
    std::string awsRegion_;
    std::string snsTopicArn_;
    std::string cloudfrontDistId_;
    std::string localAdminEmail_;
    std::string localAdminToken_;
};

}  // namespace club_cms
