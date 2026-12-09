# Build-Umgebung fuer die Android-App (android/build.sh): JDK 17, Gradle, Android-SDK ohne Android Studio.
FROM eclipse-temurin:17-jdk-jammy
ARG CMDLINE_TOOLS=11076708
ARG GRADLE_VERSION=8.9
ENV ANDROID_HOME=/opt/android-sdk \
    GRADLE_USER_HOME=/cache/gradle
# Ohne apt-get (die Ubuntu-Spiegel waren am 2026-12-01 nicht erreichbar und blockierten den Build): wget hat das
# Basisimage, entpackt wird mit `jar` aus dem JDK; das setzt keine Ausfuehrrechte, darum chmod danach.
RUN mkdir -p $ANDROID_HOME/cmdline-tools && cd $ANDROID_HOME/cmdline-tools \
    && wget -q -O /tmp/tools.zip https://dl.google.com/android/repository/commandlinetools-linux-${CMDLINE_TOOLS}_latest.zip \
    && jar xf /tmp/tools.zip && mv cmdline-tools latest && chmod -R +x latest/bin \
    && rm /tmp/tools.zip \
    && yes | $ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager --licenses >/dev/null \
    && $ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager "platforms;android-34" "platforms;android-35" "build-tools;34.0.0" "build-tools;35.0.0" >/dev/null \
    && cd /opt && wget -q -O /tmp/gradle.zip https://services.gradle.org/distributions/gradle-${GRADLE_VERSION}-bin.zip \
    && jar xf /tmp/gradle.zip && chmod +x /opt/gradle-${GRADLE_VERSION}/bin/gradle \
    && ln -s /opt/gradle-${GRADLE_VERSION}/bin/gradle /usr/local/bin/gradle \
    && rm /tmp/gradle.zip
WORKDIR /src
